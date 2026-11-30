
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "../api.js";
import { useAuth } from "./AuthContext.jsx";

const NotificationContext = createContext(null);

const POLLING_INTERVAL = 30000;

export function NotificationProvider({ children }) {
  const { user } = useAuth();

  return (
    <NotificationSession key={user?.id ?? "guest"} userId={user?.id}>
      {children}
    </NotificationSession>
  );
}

function NotificationSession({ children, userId }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const activeRef = useRef(false);
  const requestRef = useRef(null);
  const versionRef = useRef(0);
  const writingRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!userId || !activeRef.current) return;

    if (requestRef.current) {
      return requestRef.current;
    }

    const version = versionRef.current;

    const request = (async () => {
      try {
        const data = await api.get(
          "/notifications",
          { toast: false }
        );

        if (
          activeRef.current &&
          version === versionRef.current
        ) {
          setNotifications(Array.isArray(data) ? data : []);
          setError("");
        }
      } catch (err) {
        if (
          activeRef.current &&
          version === versionRef.current
        ) {
          setError(err.message);
        }
      } finally {
        if (activeRef.current) {
          setLoading(false);
        }
      }
    })();

    requestRef.current = request;

    try {
      await request;
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
      }
    }
  }, [userId]);

  useEffect(() => {
    activeRef.current = true;

    if (!userId) {
      setLoading(false);

      return () => {
        activeRef.current = false;
      };
    }

    void refresh();

    const timer = window.setInterval(() => {
      if (!writingRef.current) {
        void refresh();
      }
    }, POLLING_INTERVAL);

    return () => {
      activeRef.current = false;
      versionRef.current += 1;
      requestRef.current = null;
      window.clearInterval(timer);
    };
  }, [userId, refresh]);

  const updateReadState = async (id = null) => {
    if (!userId || writingRef.current) return;

    writingRef.current = true;
    versionRef.current += 1;
    setBusy(true);

    try {
      const path =
        id === null
          ? "/notifications/read-all"
          : `/notifications/${id}/read`;

      const result = await api.patch(
        path,
        {},
        { toast: false }
      );

      if (!activeRef.current) return;

      setNotifications((current) =>
        current.map((notification) =>
          id === null || notification.id === id
            ? { ...notification, isRead: true }
            : notification
        )
      );

      if (requestRef.current) {
        await requestRef.current;
      }

      await refresh();

      return result;
    } finally {
      writingRef.current = false;

      if (activeRef.current) {
        setBusy(false);
      }
    }
  };

  const unreadCount = notifications.filter(
    (notification) => !notification.isRead
  ).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        error,
        busy,
        refresh,
        markRead: (id) => updateReadState(id),
        markAllRead: () => updateReadState(),
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      "useNotifications phải được dùng bên trong NotificationProvider"
    );
  }

  return context;
}
