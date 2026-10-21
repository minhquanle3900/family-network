import { createContext, useContext } from 'react';

/**
 * True while the tree is seen through a share link: buttons that change it are hidden. (Members
 * who may not edit keep them: their changes become proposals.)
 */
export const ReadOnlyContext = createContext(false);

export const useReadOnly = () => useContext(ReadOnlyContext);
