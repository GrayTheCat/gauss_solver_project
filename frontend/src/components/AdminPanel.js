import React, { useEffect, useState } from 'react';

const AdminPanel = ({ user, onBack }) => {
    const [activeTab, setActiveTab] = useState('system');
    const [stats, setStats] = useState(null);
    const [usersList, setUsersList] = useState([]);

    const fetchStats = async () => {
        try {
            const res = await fetch(`/api/admin/stats/?user_id=${user.id}`);
            const data = await res.json();
            setStats(data);
        } catch (e) { console.error(e); }
    };

    const fetchUsers = async () => {
        try {
            const res = await fetch(`/api/admin/users/?requester_id=${user.id}`);
            const data = await res.json();
            if (Array.isArray(data)) setUsersList(data);
        } catch (e) { console.error(e); }
    };

    const deleteUser = async (targetId) => {
        if (!window.confirm("Ви впевнені? Це видалить користувача і ВСІ його задачі.")) return;
        try {
            const res = await fetch(`/api/users/${targetId}/delete/?requester_id=${user.id}`, { method: 'DELETE' });
            if (res.ok) fetchUsers();
            else alert("Помилка видалення");
        } catch (e) { alert("Помилка"); }
    };

    useEffect(() => {
        if (activeTab === 'system') {
            fetchStats();
            const interval = setInterval(fetchStats, 2000);
            return () => clearInterval(interval);
        } else {
            fetchUsers();
        }
    }, [activeTab, user.id]);

    return (
        <div className="dashboard-container">
            <div className="header">
                <h1>Адмін-панель</h1>
                <button onClick={onBack} className="btn-outline">Назад</button>
            </div>

            <div style={{display: 'flex', gap: '10px', marginBottom: '20px'}}>
                <button className={activeTab === 'system' ? 'btn-primary' : 'btn-outline'} onClick={() => setActiveTab('system')}>Сервери</button>
                <button className={activeTab === 'users' ? 'btn-primary' : 'btn-outline'} onClick={() => setActiveTab('users')}>Користувачі</button>
            </div>

            {activeTab === 'system' && stats && (
                <div>
                    <div style={{display: 'flex', gap: '20px', marginBottom: '30px'}}>
                        <div style={{flex: 1, background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)'}}>
                            <h3>CPU</h3>
                            <div style={{fontSize: '2em', color: stats.system.cpu > 80 ? 'red' : 'green'}}>{stats.system.cpu}%</div>
                        </div>
                        <div style={{flex: 1, background: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)'}}>
                            <h3>RAM</h3>
                            <div style={{fontSize: '2em', color: 'blue'}}>{stats.system.ram_percent}%</div>
                        </div>
                    </div>
                    <h3>Сервери</h3>
                    <table className="data-table">
                        <thead><tr><th>Назва</th><th>Статус</th><th>Активні</th><th>В черзі</th></tr></thead>
                        <tbody>
                            {stats.workers.map(w => (
                                <tr key={w.name}>
                                    <td>{w.name}</td>
                                    <td style={{color: 'green'}}>Online</td>
                                    <td>{w.active}</td>
                                    <td>{w.queued}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {activeTab === 'users' && (
                <div>
                    <table className="data-table">
                        <thead><tr><th>ID</th><th>Email</th><th>Роль</th><th>Дії</th></tr></thead>
                        <tbody>
                            {usersList.map(u => (
                                <tr key={u.id}>
                                    <td>{u.id}</td>
                                    <td>{u.email}</td>
                                    <td>{u.is_superuser ? <span className="status-badge status-ERROR">ADMIN</span> : 'Користувач'}</td>
                                    <td>
                                        {!u.is_superuser && (
                                            <button onClick={() => deleteUser(u.id)} className="btn-danger btn-sm">Видалити</button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default AdminPanel;