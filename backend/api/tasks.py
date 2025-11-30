from celery import shared_task
from .models import Task
import json
import numpy as np
import time

@shared_task(bind=True)
def solve_matrix_task(self, task_id):
    try:
        task = Task.objects.get(id=task_id)
        task.status = 'PROCESSING'
        task.save(update_fields=['status'])

        file_path = task.input_file.path
        matrix_data = []
        with open(file_path, 'r') as f:
            for line in f:
                matrix_data.append([float(x) for x in line.strip().split()])

        matrix = np.array(matrix_data)
        n = len(matrix)
        A = matrix[:, :-1]
        b = matrix[:, -1]

        # 2. Метод Гауса (Прямий хід)
        for i in range(n):
            task.refresh_from_db() 
            if task.status == 'CANCELLED':
                return "Task Cancelled by User"
            
            pivot = A[i][i]
            for j in range(i + 1, n):
                factor = A[j][i] / pivot
                A[j] -= factor * A[i]
                b[j] -= factor * b[i]
            
            progress = int((i / n) * 50)
            task.progress = progress
            task.save(update_fields=['progress']) 

        # 3. Метод Гауса (Зворотній хід)
        x = np.zeros(n)
        for i in range(n - 1, -1, -1):
            task.refresh_from_db()
            if task.status == 'CANCELLED':
                return "Task Cancelled by User"

            sum_ax = sum(A[i][j] * x[j] for j in range(i + 1, n))
            x[i] = (b[i] - sum_ax) / A[i][i]
            
            progress = 50 + int(((n - 1 - i) / n) * 50)
            task.progress = progress
            task.save(update_fields=['progress'])

        # 4. Завершення
        task.result = x.tolist()
        task.status = 'COMPLETED'
        task.progress = 100
        task.save()
        return "Done"

    except Exception as e:
        task.status = 'ERROR'
        task.result = {'error': str(e)}
        task.save()