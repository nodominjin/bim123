const icon=(name)=>{
 const paths={
 shield:'M12 3 4 6v6q1 6 8 9 7-3 8-9V6ZM8 12l3 3 5-6',
 help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9q1-4 5-2t-1 5l-1 1v1M12 17h.01',
 layers:'m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5',
 cube:'m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
 boxes:'m7 5 5-3 5 3v6l-5 3-5-3zM7 5l5 3 5-3M12 8v6M7 10l-5 3v6l5 3 5-3v-6M17 10l5 3v6l-5 3-5-3M2 13l5 3 5-3 5 3 5-3M7 16v6m10-6v6',
 filedown:'M14 2H5v20h14V7l-5-5v6h5M12 11v7m-3-3 3 3 3-3',
 upload:'M3 15v5h18v-5M12 16V3M6 9l6-6 6 6',
 link:'m10 13 4-4m-6 1-3 3a4 4 0 0 0 6 6l3-3m2-2 3-3a4 4 0 0 0-6-6l-3 3',
 won:'M21.8 12a9.8 9.8 0 1 1-19.6 0 9.8 9.8 0 1 1 19.6 0M6 8l3 9 3-9 3 9 3-9M5 12h14',
 alert:'M10 4q2-3 4 0l8 14q1 2-2 2H4q-3 0-2-2ZM12 9v4m0 3h.01',
 right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',down:'m6 9 6 6 6-6',
 tree:'M3 3h6v6H3zM6 9v9h8M6 13h8M14 10h7v5h-7zM14 17h7v5h-7z',
 collapse:'M6 4l6 5 6-5M6 20l6-5 6 5',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
 home:'M2 11 12 3l10 8M5 10v11h5v-7h4v7h5V10',
 top:'M3 5h18v14H3zM7 9h10M7 15h10',
 side:'M2 19h20M4 17V8h16v9M3 5h18M8 12v5m8-5v5',
 minus:'M5 12h14',plus:'M5 12h14M12 5v14',
 focus:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 isolate:'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 detail:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
 sliders:'M3 6h4m4 0h10M7 4h4v4H7zM3 12h11m4 0h3m-7-2h4v4h-4zM3 18h2m4 0h12M5 16h4v4H5z',
 table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
 download:'M3 16v5h18v-5M12 3v13m-5-5 5 5 5-5',
 close:'M5 5l14 14M5 19 19 5',copy:'M9 8h11v13H9zM5 16H3V3h12v2',
 folder:'M3 5h7l2 3h9v12H3z',check:'m4 13 5 5L20 6',
 sheet:'M14 3H5v18h14V8l-5-5v5h5M9 11l6 6M9 17l6-6'
 };
 return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+(paths[name]||paths.cube)+'"/></svg>';
};
for(const node of document.querySelectorAll('[data-i]'))node.outerHTML=icon(node.dataset.i);

