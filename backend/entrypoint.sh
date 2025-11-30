# 1. Створюємо міграції
python manage.py makemigrations api
python manage.py makemigrations

# 2. Застосовуємо їх до бази
python manage.py migrate
python manage.py migrate django_celery_results

# 3. Збираємо статику
python manage.py collectstatic --noinput

# 4. Запускаємо сервер
daphne -b 0.0.0.0 -p 8000 config.asgi:application