/* Importing the approved reference changes only this registry and adds WebP crops. */
(function(root){const names=['mountain','town','block','stadium','castle','cave','arena','club'];const assets=Object.fromEntries(names.map(n=>[n,'hq23/art/'+n+'.svg']));root.HQ23Art=Object.freeze({source:'original-vector-candidate',assets:Object.freeze(assets),url:n=>assets[n]||assets.mountain});})(window);
