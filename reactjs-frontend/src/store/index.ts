import { configureStore } from '@reduxjs/toolkit';
import authReducer from './auth/authSlice';
import systemReducer from './systemSettingsSlice';
import pendingReducer from "./pendingSlice";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    systemSettings: systemReducer,
    pending: pendingReducer,
  },
  devTools: true,
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;