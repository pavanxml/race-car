import React from 'react';
import {createRoot} from 'react-dom/client';
import Apex from '../app/ui/Apex';
import '../app/globals.css';
import '../app/refined.css';
import '../app/race.css';
import '../app/race-polish.css';
import './native.css';
createRoot(document.getElementById('root')!).render(<Apex/>);
