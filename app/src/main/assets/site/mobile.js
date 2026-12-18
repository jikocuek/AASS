(function(){
var b=document.body,F=/^(INPUT|TEXTAREA|SELECT)$/,NO=/^(range|checkbox|color|file|radio|button)$/;
function isF(t){return t&&F.test(t.tagName)&&!NO.test(t.type||'')}
document.addEventListener('focusin',function(e){var t=e.target;if(!isF(t))return;b.classList.add('kbd');
setTimeout(function(){try{t.scrollIntoView({block:'center',behavior:'smooth'})}catch(_){}},320)},{passive:true});
document.addEventListener('focusout',function(){setTimeout(function(){if(!isF(document.activeElement))b.classList.remove('kbd')},80)},{passive:true});
})();
