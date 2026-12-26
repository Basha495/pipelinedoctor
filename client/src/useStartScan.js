import { useState } from 'react';
import { useNavigate } from 'react-router';
import { startScan } from './api.js';

// Starts a scan and opens its page. The form and the "Scan again" button both use it.
export function useStartScan() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);

  async function start(project) {
    setStarting(true);
    setError(null);
    try {
      const { scanId } = await startScan(project);
      navigate(`/scans/${scanId}`);
    } catch (problem) {
      setError(problem);
      setStarting(false);
    }
  }

  return { start, starting, error };
}
