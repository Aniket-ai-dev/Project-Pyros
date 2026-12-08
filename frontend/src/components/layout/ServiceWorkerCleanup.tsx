'use client';

import { useEffect } from 'react';
import { cleanupLegacyServiceWorkers } from '@/lib/serviceWorkerCleanup.js';

export default function ServiceWorkerCleanup() {
  useEffect(() => {
    void cleanupLegacyServiceWorkers().catch(() => {
      // Silent cleanup never surfaces uncaught errors
    });
  }, []);

  return null;
}
