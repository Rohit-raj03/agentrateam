import React from 'react';
import { Provider } from 'react-redux';
import { store } from '../store.js';
import { AppErrorBoundary } from '../../shared/components/ui/AppErrorBoundary.jsx';

export const AppProviders = ({ children }) => {
  return (
    <AppErrorBoundary>
      <Provider store={store}>
        {children}
      </Provider>
    </AppErrorBoundary>
  );
};

export default AppProviders;
