from django.urls import path
from . import views

urlpatterns = [
    path('auth/', views.auth_user),
    path('tasks/', views.get_tasks),
    path('tasks/create/', views.create_task),
    path('tasks/<int:task_id>/cancel/', views.cancel_task),
    path('tasks/<int:task_id>/delete/', views.delete_task),
    path('admin/stats/', views.system_stats),
    path('admin/users/', views.get_users),
    path('users/<int:target_user_id>/delete/', views.delete_user_account),
]