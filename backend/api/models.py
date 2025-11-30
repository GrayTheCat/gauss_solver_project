from django.db import models

class User(models.Model):
    email = models.CharField(max_length=50, unique=True)
    password = models.CharField(max_length=255)
    is_superuser = models.BooleanField(default=False)

    class Meta:
        managed = True
        db_table = 'users'

class Task(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'В черзі'),
        ('PROCESSING', 'В обробці'),
        ('COMPLETED', 'Завершено'),
        ('CANCELLED', 'Скасовано'),
        ('ERROR', 'Помилка'),
    ]

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    progress = models.IntegerField(default=0, db_column='progres')
    result = models.JSONField(null=True, blank=True)

    input_file = models.FileField(upload_to='uploads/', null=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, db_column='user_id')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = True
        db_table = 'tasks'