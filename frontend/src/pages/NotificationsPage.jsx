
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/endpoints';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await api.listNotifications();
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err.message || 'Benachrichtigungen konnten nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadNotifications();
  }, [loadNotifications]);

  async function markAsRead(notification) {
    try {
      const updated = await api.updateNotification(notification.id, true);

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, ...updated, is_read: true }
            : item
        )
      );
    } catch (err) {
      setError(
        err.message || 'Benachrichtigung konnte nicht aktualisiert werden.'
      );
    }
  }

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read
  ).length;

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Benachrichtigungen</h2>
          <p>
            {unreadCount} ungelesene Benachrichtigung
            {unreadCount === 1 ? '' : 'en'}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={loadNotifications}
          disabled={loading}
        >
          Aktualisieren
        </button>
      </div>

      {loading && (
        <div className="state" role="status">
          <span className="spinner" />
          <p>Benachrichtigungen werden geladen …</p>
        </div>
      )}

      {error && (
        <div className="state state-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadNotifications}
          >
            Erneut versuchen
          </button>
        </div>
      )}

      {!loading && !error && notifications.length === 0 && (
        <div className="state">
          <h3>Keine Benachrichtigungen</h3>
          <p>Wenn es etwas Neues gibt, erscheint es hier.</p>
        </div>
      )}

      {!loading && !error && notifications.length > 0 && (
        <div className="notification-list">
          {notifications.map((notification) => (
            <article
              key={notification.id}
              className={`notification-item ${
                notification.is_read ? 'is-read' : 'is-unread'
              }`}
            >
              <div className="notification-content">
                <div className="notification-message">
                  {notification.message}
                </div>

                <div className="notification-meta">
                  {notification.type}
                  {' · '}
                  {notification.created_at
                    ? new Date(notification.created_at).toLocaleString('de-DE')
                    : ''}
                </div>
              </div>

              {!notification.is_read && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => markAsRead(notification)}
                >
                  Als gelesen markieren
                </button>
              )}

              {notification.is_read && (
                <span className="notification-read-label">
                  Gelesen
                </span>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
