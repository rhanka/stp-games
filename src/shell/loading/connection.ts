import { useEffect, useRef, useState } from 'preact/hooks';

const connected = () => navigator.onLine !== false;

/** Whether the browser believes that it has a connection. `onBack` is called when it comes back. */
export function useConnection(onBack: () => void): boolean {
  const [online, setOnline] = useState(connected);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const follow = () => {
      setOnline(connected());
      if (connected()) back.current();
    };
    window.addEventListener('online', follow);
    window.addEventListener('offline', follow);
    return () => {
      window.removeEventListener('online', follow);
      window.removeEventListener('offline', follow);
    };
  }, []);
  return online;
}
