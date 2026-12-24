process.env.KORDOC_OFFLINE='1'
const {parse}=await import('kordoc');const d='/tmp/tools-research/'
for(const f of ['samples/회의록.docx','samples/재고.xlsx','t.hwpx','min/hwp_table_test_saved.hwp','min/footnote-tbox-01.hwp','../ws1/nv.pdf','samples/빈.pdf']){const t=Date.now();try{const r=await parse(d+f);console.log(f,r.success,r.error||'',(r.markdown||'').length,Date.now()-t,'ms',JSON.stringify(r.warnings||'').slice(0,250), r.isImageBased)}catch(e){console.log(f,'THROW',e.message)}}
