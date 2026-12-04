import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { TrackerProvider } from './context/TrackerProvider.jsx';
import './styles.css';
import './styles/v14.css';
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><TrackerProvider><App /></TrackerProvider></BrowserRouter></React.StrictMode>);
