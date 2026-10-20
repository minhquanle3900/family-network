import { useCallback, useState } from 'react';
import { People } from '../types';

/**
 * Who the person using this browser is in the tree ("Đây là tôi"). Kept per device, not in the
 * family data: relatives sharing one backup file each choose themselves.
 */
const ME_KEY = 'familyTreeData.me';
const PROMPT_DISMISSED_KEY = 'familyTreeData.mePromptDismissed';

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* a preference only */ }
};

export const useMe = (people: People) => {
  const [storedId, setStoredId] = useState(() => read(ME_KEY));
  const [promptDismissed, setPromptDismissed] = useState(() => read(PROMPT_DISMISSED_KEY) === '1');
  // A deleted person (or another tree) simply means "not chosen"; the choice comes back with an undo.
  const meId = storedId && people[storedId] ? storedId : null;

  const setMe = useCallback((id: string | null) => {
    setStoredId(id);
    write(ME_KEY, id);
  }, []);
  const dismissPrompt = useCallback(() => {
    setPromptDismissed(true);
    write(PROMPT_DISMISSED_KEY, '1');
  }, []);

  return { meId, setMe, promptDismissed, dismissPrompt };
};
