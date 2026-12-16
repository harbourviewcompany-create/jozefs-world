(()=>{'use strict';
 const categories=['play','world','club','family'],nav=[...document.querySelectorAll('[data-category]')],panels=categories.map(id=>document.getElementById(id));if(panels.some(p=>!p))return;
 // Review-only alternative layouts. Main selection defaults to the editorial launcher.
 const concept=new URLSearchParams(location.search).get('concept');if(['library','posters','rail','atlas'].includes(concept))document.body.dataset.concept=concept;
 function activate(){const raw=location.hash.slice(1),id=categories.includes(raw)?raw:'play';for(const p of panels)p.hidden=p.id!==id;for(const a of nav){if(a.dataset.category===id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}}
 document.body.classList.add('enhanced');activate();window.addEventListener('hashchange',()=>{activate();window.scrollTo(0,0)});window.addEventListener('pageshow',activate);
})();