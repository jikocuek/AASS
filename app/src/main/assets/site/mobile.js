(function(){
var d=document.documentElement,b=document.body,F=/^(INPUT|TEXTAREA)$/,NO=/^(range|checkbox|color|file|radio|button|submit)$/;
window.__zInsets=function(t,bt,l,r,ime){
  d.style.setProperty('--sat',t+'px');
  d.style.setProperty('--sab',(ime?0:bt)+'px');
  b.classList.toggle('kbd',!!ime);
};
document.addEventListener('focusin',function(e){var t=e.target;
  if(t&&F.test(t.tagName)&&!NO.test(t.type||''))setTimeout(function(){try{t.scrollIntoView({block:'center',behavior:'smooth'})}catch(_){}},350);
},{passive:true});
})();
