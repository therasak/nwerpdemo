import { ToastContainer } from 'react-toastify';
import AppRoutes from './routes/AppRoutes';
import type { AppDispatch, RootState } from './store';
import { useDispatch, useSelector } from 'react-redux';
import { useEffect, useState } from 'react';
import { hydrateFromStorage, fetchSystemSettings } from '@store/systemSettingsSlice';
import { fetchPendingCounts } from "@store/pendingSlice";
import { SetupStatusProvider } from '@context/SetupStatusContext';

function App() {
  const dispatch: AppDispatch = useDispatch();
  const { token } = useSelector((state: RootState) => state.auth);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    //localStorage.removeItem('systemSettings'); //for debug purpose
    dispatch(hydrateFromStorage())
      .unwrap()
      .then((settings) => {
        if (!settings && token) {
          return dispatch(fetchSystemSettings(token));
        }
      })
      .finally(() => {
        setHydrated(true);
      });
  }, [dispatch, token]);

  useEffect(() => {
    if (!token) return;
    
    dispatch(fetchPendingCounts());

    // Optional: auto refresh every 30 sec
    const interval = setInterval(() => {
      dispatch(fetchPendingCounts());
    }, 30000);

    return () => clearInterval(interval);
  }, [dispatch, token]);

  // Block rendering until hydration done
  if (!hydrated) {
    return (
      <></>
      // <div className="flex items-center justify-center h-screen">
      //   <div className='text-center text-2xl font-bold'><Loader2Icon className='animate-spin text-purple-600 h-10 w-10' /></div>
      // </div>
    );
  }

  return (
    <>
      <SetupStatusProvider>
        <AppRoutes />
      </SetupStatusProvider>
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="light"
      />
    </>
  );
}

export default App;
