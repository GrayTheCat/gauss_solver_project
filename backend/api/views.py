from rest_framework.decorators import api_view, parser_classes
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.response import Response
from .models import User, Task
from .serializers import TaskSerializer, UserSerializer
from .tasks import solve_matrix_task
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
import psutil
from config.celery import app as celery_app
from django.contrib.auth.hashers import make_password, check_password

ADMIN_SECRET_KEY = "my_super_secret_admin_code_2025" 

@api_view(['POST'])
def auth_user(request):
    email = request.data.get('email')
    password = request.data.get('password')
    action = request.data.get('action')
    admin_code = request.data.get('admin_code', '') 

    if not email or not password:
        return Response({'error': 'Поля не можуть бути пустими'}, status=400)
    if '.com' not in email:
        return Response({'error': 'Email повинен бути справжнім'}, status=400)

    if action == 'register':
        if User.objects.filter(email=email).exists():
            return Response({'error': 'Користувач вже існує'}, status=400)

        is_admin = False
        if admin_code == ADMIN_SECRET_KEY:
            is_admin = True
        
        hashed_password = make_password(password)

        user = User.objects.create(
            email=email, 
            password=hashed_password, 
            is_superuser=is_admin
        )
        
        return Response({
            'user': UserSerializer(user).data,
            'message': 'Адміністратора створено' if is_admin else 'Користувача створено'
        })

    elif action == 'login':
        try:
            user = User.objects.get(email=email)
            if check_password(password, user.password):
                return Response({'user': UserSerializer(user).data})
            else:
                return Response({'error': 'Невірний пароль'}, status=401)
        except User.DoesNotExist:
            return Response({'error': 'Користувача не знайдено'}, status=401)

    return Response({'error': 'Невідома дія'}, status=400)

@api_view(['GET'])
def get_tasks(request):
    user_id = request.query_params.get('user_id')
    is_superuser = request.query_params.get('is_superuser') == 'true'

    if is_superuser:
        tasks = Task.objects.all()
    elif user_id:
        tasks = Task.objects.filter(user_id=user_id)
    else:
        return Response([])

    return Response(TaskSerializer(tasks, many=True).data)

@api_view(['POST'])
@parser_classes([MultiPartParser, FormParser])
def create_task(request):
    user_id = request.data.get('user_id')
    file_obj = request.FILES.get('file')
    
    MAX_N = 2000

    if not user_id or not file_obj:
        return Response({'error': 'Відсутній файл або ID користувача'}, status=400)

    if not file_obj.name.endswith('.txt'):
        return Response({'error': 'Невірний формат файлу. Дозволено лише .txt'}, status=400)

    try:
        content = file_obj.read().decode('utf-8')
        
        file_obj.seek(0) 

        lines = [line.strip() for line in content.split('\n') if line.strip()]
        
        if not lines:
             return Response({'error': 'Файл порожній'}, status=400)

        matrix = []
        for line_num, line in enumerate(lines, 1):
            try:
                row = [float(x) for x in line.split()]
                matrix.append(row)
            except ValueError:
                return Response({'error': f'Рядок {line_num} містить нечислові дані'}, status=400)

        rows_count = len(matrix)
        cols_count = len(matrix[0])

        if rows_count > MAX_N:
             return Response({'error': f'Матриця занадто велика ({rows_count} рядків). Максимум {MAX_N}.'}, status=400)

        for i, row in enumerate(matrix):
            if len(row) != cols_count:
                 return Response({'error': f'Рядок {i+1} має іншу кількість чисел ({len(row)}), очікувалось {cols_count}.'}, status=400)
        
        if cols_count != rows_count + 1:
            return Response({
                'error': f'Невірний формат розширеної матриці. Для {rows_count} рівнянь очікується {rows_count + 1} стовпців (матриця + вектор). Отримано: {rows_count}x{cols_count}'
            }, status=400)

    except Exception as e:
        return Response({'error': f'Помилка обробки файлу: {str(e)}'}, status=400)

    try:
        user = User.objects.get(id=user_id)

        task = Task.objects.create(
            user=user,
            input_file=file_obj,
            status='PENDING',
            progress=0,
            result={}
        )

        solve_matrix_task.delay(task.id)

        return Response(TaskSerializer(task).data)
    except Exception as e:
        return Response({'error': str(e)}, status=500)

@api_view(['POST'])
def cancel_task(request, task_id):
    try:
        task = Task.objects.get(id=task_id)
        if task.status in ['PENDING', 'PROCESSING']:
            task.status = 'CANCELLED'
            task.save()
            return Response({'message': 'Сигнал скасування відправлено'})
        return Response({'error': 'Задачу не можна скасувати (вже завершена)'}, status=400)
    except Task.DoesNotExist:
        return Response({'error': 'Задачу не знайдено'}, status=404)

@api_view(['GET'])
def get_tasks(request):
    user_id = request.query_params.get('user_id')
    is_superuser = request.query_params.get('is_superuser') == 'true'

    if is_superuser:
        tasks = Task.objects.all().order_by('-id')
    elif user_id:
        tasks = Task.objects.filter(user_id=user_id).order_by('-id')
    else:
        return Response([])

    return Response(TaskSerializer(tasks, many=True).data)

@api_view(['DELETE'])
def delete_task(request, task_id):
    requester_id = request.query_params.get('user_id')
    if not requester_id:
        return Response({'error': 'Не вказано ID користувача'}, status=400)

    try:
        task = Task.objects.get(id=task_id)
        requester = User.objects.get(id=requester_id)

        # Перевірка прав
        if task.user.id != requester.id and not requester.is_superuser:
            return Response({'error': 'Ви не маєте прав видаляти цю задачу'}, status=403)

        if task.status not in ['COMPLETED', 'CANCELLED', 'ERROR']:
            return Response({'error': 'Можна видаляти тільки завершені або скасовані задачі'}, status=400)

        if requester.is_superuser and task.user.id != requester.id:
            channel_layer = get_channel_layer()
            async_to_sync(channel_layer.group_send)(
                f"user_{task.user.id}",
                {
                    "type": "send_notification",
                    "message": f"Вашу задачу (ID: {task.id}) було видалено адміністратором."
                }
            )

        task.input_file.delete()
        task.delete()
        
        return Response({'message': 'Задачу видалено'}, status=200)

    except Task.DoesNotExist:
        return Response({'error': 'Задачу не знайдено'}, status=404)
    except User.DoesNotExist:
        return Response({'error': 'Користувача не знайдено'}, status=404)
    
@api_view(['GET'])
def system_stats(request):
    user_id = request.query_params.get('user_id')
    if not user_id:
        return Response({'error': 'Не вказано ID користувача'}, status=400)
    try:
        user = User.objects.get(id=user_id)
        if not user.is_superuser:
            return Response({'error': 'Доступ заборонено'}, status=403)

        cpu_usage = psutil.cpu_percent(interval=None)
        memory = psutil.virtual_memory()
        
        i = celery_app.control.inspect()
        active_tasks = i.active() or {}
        reserved_tasks = i.reserved() or {}
        workers_stats = i.stats() or {}

        workers_data = []
        if workers_stats:
            for worker_name, stats in workers_stats.items():
                active_count = len(active_tasks.get(worker_name, []))
                reserved_count = len(reserved_tasks.get(worker_name, []))
                
                workers_data.append({
                    'name': worker_name,
                    'active': active_count,
                    'queued': reserved_count,
                    'status': 'Online',
                    'concurrency': stats['pool']['max-concurrency']
                })

        data = {
            'system': {
                'cpu': cpu_usage,
                'ram_percent': memory.percent,
                'ram_used': round(memory.used / (1024**3), 2),
                'ram_total': round(memory.total / (1024**3), 2),
            },
            'workers': workers_data,
            'total_active_tasks': sum(w['active'] for w in workers_data),
            'total_queued_tasks': sum(w['queued'] for w in workers_data)
        }
        return Response(data)

    except User.DoesNotExist:
        return Response({'error': 'Користувача не знайдено'}, status=404)
    except Exception as e:
        return Response({'error': str(e)}, status=500)
    
@api_view(['GET'])
def get_users(request):
    requester_id = request.query_params.get('requester_id')
    if not requester_id:
        return Response({'error': 'Не авторизовано'}, status=403)

    try:
        admin = User.objects.get(id=requester_id)
        if not admin.is_superuser:
            return Response({'error': 'Доступ заборонено'}, status=403)
        
        users = User.objects.all().order_by('id')
        return Response(UserSerializer(users, many=True).data)
    except User.DoesNotExist:
        return Response({'error': 'Адміна не знайдено'}, status=404)

@api_view(['DELETE'])
def delete_user_account(request, target_user_id):
    requester_id = request.query_params.get('requester_id')
    
    if not requester_id:
        return Response({'error': 'Не авторизовано'}, status=403)

    try:
        requester = User.objects.get(id=requester_id)
        target_user = User.objects.get(id=target_user_id)

        if str(requester.id) != str(target_user_id) and not requester.is_superuser:
            return Response({'error': 'Ви не можете видалити цей акаунт'}, status=403)

        target_user.delete()
        return Response({'message': 'Користувача видалено'})

    except User.DoesNotExist:
        return Response({'error': 'Користувача не знайдено'}, status=404)