import React, { useEffect, useState, useCallback, useRef } from 'react';

const Dashboard = ({ user, onLogout }) => {
    const [tasks, setTasks] = useState([]);
    const [file, setFile] = useState(null);
    const [notification, setNotification] = useState(null); // Стан для сповіщення
    const socketRef = useRef(null);

    useEffect(() => {
        document.title = "Gauss Solver";
    }, []);

    useEffect(() => {
        // Визначаємо протокол (ws або wss) і хост
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/notifications/${user.id}/`;

        console.log("Connecting to WS:", wsUrl);
        const socket = new WebSocket(wsUrl);
        socketRef.current = socket;

        socket.onopen = () => console.log("WebSocket Connected");
        
        socket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.message) {
                console.log("New Notification:", data.message);
                setNotification(data.message);
                setTimeout(() => setNotification(null), 7000);
                fetchTasks();
            }
        };

        return () => {
            if (socketRef.current) socketRef.current.close();
        };
    }, [user.id]);

    const fetchTasks = useCallback(async () => {
        try {
            const res = await fetch(`/api/tasks/?user_id=${user.id}&is_superuser=${user.is_superuser}`);
            const data = await res.json();
            if (Array.isArray(data)) setTasks(data);
        } catch (e) { console.error(e); }
    }, [user.id, user.is_superuser]);

    useEffect(() => {
        fetchTasks();
        const interval = setInterval(fetchTasks, 5000);
        return () => clearInterval(interval);
    }, [fetchTasks]);

    const handleUpload = async (e) => {
        e.preventDefault();
        if (!file) return alert("Виберіть файл");
        const formData = new FormData();
        formData.append('file', file);
        formData.append('user_id', user.id);

        try {
            const res = await fetch('/api/tasks/create/', { method: 'POST', body: formData });
            if (res.ok) {
                setFile(null);
                document.getElementById('fileInput').value = ""; 
                fetchTasks();
            } else {
                const err = await res.json();
                alert(err.error || "Помилка");
            }
        } catch (err) { alert("Сервер не відповідає"); }
    };

    const handleCancel = async (taskId) => {
        await fetch(`/api/tasks/${taskId}/cancel/`, { method: 'POST' });
        fetchTasks();
    };

    const handleDelete = async (taskId) => {
        if (!window.confirm("Видалити задачу з історії?")) return;
        const res = await fetch(`/api/tasks/${taskId}/delete/?user_id=${user.id}`, { method: 'DELETE' });
        if (res.ok) fetchTasks();
    };

    const handleDeleteMyAccount = async () => {
        if (!window.confirm("УВАГА: Це видалить ваш акаунт. Продовжити?")) return;
        try {
            const res = await fetch(`/api/users/${user.id}/delete/?requester_id=${user.id}`, { method: 'DELETE' });
            if (res.ok) { alert("Акаунт видалено."); onLogout(); }
        } catch (e) { alert("Помилка сервера"); }
    };

    const getFileName = (url) => {
        if (!url) return "Файл";
        return decodeURIComponent(url.split('/').pop()).replace(/_[a-zA-Z0-9]{7}(\.[a-zA-Z0-9]+)$/, '$1');
    };

    const downloadResult = (task) => {
        if (!task.result) return;
        let content = Array.isArray(task.result) ? task.result.join('\n') : JSON.stringify(task.result, null, 2);
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const originalName = getFileName(task.input_file);
        const name = originalName.substring(0, originalName.lastIndexOf('.')) || originalName;
        a.download = `${name}_result.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    return (
        <div>
            {notification && (
                <div style={{
                    position: 'fixed', top: '20px', right: '20px', zIndex: 9999,
                    background: '#fee2e2', color: '#991b1b', padding: '15px 20px',
                    borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                    borderLeft: '5px solid #ef4444', fontWeight: '500', animation: 'fadeIn 0.5s'
                }}>
                    {notification}
                </div>
            )}

            <div className="header">
                <h1 className="brand-title">Gauss Solver</h1>
                <div className="user-controls">
                    <span className="user-email">{user.email} {user.is_superuser && '(ADMIN)'}</span>
                    <button onClick={onLogout} className="btn-outline btn-sm">Вийти</button>
                    <button onClick={handleDeleteMyAccount} className="btn-danger btn-sm">Видалити акаунт</button>
                </div>
            </div>

            <div className="dashboard-container">
                <div className="create-task-card">
                    <h3 style={{marginTop: 0}}>Створити нове завдання</h3>
                    <form onSubmit={handleUpload} className="create-task-form" style={{display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '20px'}}>
                        <input id="fileInput" type="file" className="auth-input" style={{width: 'auto', marginBottom: 0}} onChange={e => setFile(e.target.files[0])} />
                        <button type="submit" className="btn-primary" disabled={!file}>Завантажити та розв'язати</button>
                    </form>
                </div>

                <h3>Історія завдань</h3>
                {tasks.map(task => (
                    <div key={task.id} className="task-card">
                        <div className="task-header">
                            <div className="task-title-group">
                                <div className="task-filename">{getFileName(task.input_file)}</div>
                                <div className="task-id">ID: {task.id}</div>
                            </div>
                            <span className={`status-badge status-${task.status}`}>{task.status}</span>
                        </div>
                        
                        <div className="progress-track">
                            <div className="progress-fill" style={{width: `${task.progress}%`, background: task.status === 'ERROR' ? 'var(--danger)' : 'var(--success)'}}></div>
                        </div>
                        <div style={{fontSize: '12px', textAlign: 'right', marginBottom: '5px'}}>{task.progress}%</div>

                        <div className="task-actions">
                            {task.status === 'COMPLETED' && <button onClick={() => downloadResult(task)} className="btn-success btn-sm">Результат</button>}
                            {(!['COMPLETED', 'CANCELLED', 'ERROR'].includes(task.status)) && <button onClick={() => handleCancel(task.id)} className="btn-warning btn-sm">Скасувати</button>}
                            {['COMPLETED', 'CANCELLED', 'ERROR'].includes(task.status) && <button onClick={() => handleDelete(task.id)} className="btn-danger btn-sm">Видалити</button>}
                            {task.status === 'ERROR' && <span style={{color: 'var(--danger)', width: '100%', marginTop: '10px'}}>Помилка: {JSON.stringify(task.result)}</span>}
                        </div>
                        <div style={{fontSize: '11px', color: '#9ca3af', marginTop: '10px', textAlign: 'right'}}>{new Date(task.created_at).toLocaleString()}</div>
                    </div>
                ))}
                {tasks.length === 0 && <div style={{textAlign: 'center', padding: '40px', color: '#9ca3af'}}>Список задач порожній</div>}
            </div>
        </div>
    );
};

export default Dashboard;