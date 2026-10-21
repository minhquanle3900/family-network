import { useCallback, useState } from 'react';
import { People } from '../types';

/**
 * Who the person using this browser is in the tree ("Đây là tôi"). Kept per device, not in the
 * family data: relatives sharing one backup file each choose themselves. `scope` keeps one choice
 * per tree (the one in this browser, each family on the server).
 */
const ME_KEY = 'familyTreeData.me';
const PROMPT_DISMISSED_KEY = 'familyTreeData.mePromptDismissed';

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* a preference only */ }
};

export const useMe = (people: People, scope?: string) => {
  const key = scope ? `${ME_KEY}.${scope}` : ME_KEY;
  const [storedId, setStoredId] = useState(() => read(key));
  const [promptDismissed, setPromptDismissed] = useState(() => read(PROMPT_DISMISSED_KEY) === '1');
  // A deleted person (or another tree) simply means "not chosen"; the choice comes back with an undo.
  const meId = storedId && people[storedId] ? storedId : null;

  const setMe = useCallback((id: string | null) => {
    setStoredId(id);
    write(key, id);
  }, [key]);
  const dismissPrompt = useCallback(() => {
    setPromptDismissed(true);
    write(PROMPT_DISMISSED_KEY, '1');
  }, []);

  return { meId, setMe, promptDismissed, dismissPrompt };
};
