// One-time migration of the older repository session key to the published site's
// key. Never keep two independent copies that can revive a logged-out session.
(()=>{
 try{
  const old="xwelioClient"+"Token",key="xwelio_customer_token";
  const saved=localStorage.getItem(key)||sessionStorage.getItem(key)||localStorage.getItem(old)||sessionStorage.getItem(old);
  if(saved&&!localStorage.getItem(key))localStorage.setItem(key,saved);
  localStorage.removeItem(old);sessionStorage.removeItem(old);
 }catch{/* Storage availability is handled by the page's existing login UI. */}
})();
