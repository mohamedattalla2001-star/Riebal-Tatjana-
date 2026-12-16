/* Service Worker: zeigt Push-Mitteilungen an und öffnet beim Antippen die App */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{let d={};try{d=e.data?e.data.json():{}}catch{d={body:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.title||"Tico 🐾",{body:d.body||"",icon:"icon.png",badge:"icon.png",data:{url:d.url||"./"},tag:d.tag||undefined}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const url=new URL((e.notification.data&&e.notification.data.url)||"./",self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{for(const c of list){if("focus" in c){c.navigate&&c.url!==url&&c.navigate(url);return c.focus()}}return self.clients.openWindow(url)}))});
