import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { Quality, RoomType, Style } from './constants';

export interface Account {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'USER' | 'ADMIN';
  emailVerified: boolean;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: Account | null;
  setSession: (value: { accessToken: string; refreshToken: string; user: Account | null }) => void;
  setUser: (user: Account | null) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: (value) => set(value),
      setUser: (user) => set({ user }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    { name: 'vs-auth', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

interface DraftState {
  projectId?: string;
  projectName?: string;
  uploadId?: string;
  localUri?: string;
  roomType?: RoomType;
  style?: Style;
  quality: Quality;
  instructions: string;
  variations: number;
  jobId?: string;
  patch: (value: Partial<Omit<DraftState, 'patch' | 'reset'>>) => void;
  reset: () => void;
}

const emptyDraft = {
  quality: 'STANDARD' as Quality,
  instructions: '',
  variations: 1,
};

export const useDraft = create<DraftState>()(
  persist(
    (set) => ({
      ...emptyDraft,
      patch: (value) => set(value),
      reset: () => set({ ...emptyDraft, projectId: undefined, projectName: undefined, uploadId: undefined, localUri: undefined, roomType: undefined, style: undefined, jobId: undefined }),
    }),
    { name: 'vs-draft', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
