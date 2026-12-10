// Customer authentication exists only for the current browser tab.
(()=>{
 try{
  const old="xwelioClient"+"Token",key="xwelio_customer_token";
  const saved=sessionStorage.getItem(key)||sessionStorage.getItem(old);
  if(saved&&!sessionStorage.getItem(key))sessionStorage.setItem(key,saved);
  localStorage.removeItem(key);localStorage.removeItem(old);sessionStorage.removeItem(old);
 }catch{/* Storage availability is handled by the page's existing login UI. */}
})();
