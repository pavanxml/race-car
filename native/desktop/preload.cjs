const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('apexDesktop',Object.freeze({rooms:body=>ipcRenderer.invoke('apex:rooms',body)}));
