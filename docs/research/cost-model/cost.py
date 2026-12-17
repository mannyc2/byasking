# Tutor cost model (Cloudflare Workers Paid + hosted agent), prices read 2026-12-01.
# See the Claude Doc "Tutor cost at scale" for sources and assumptions.
# Per active learner per month: 325 MCP requests, 56 web requests, 8 ms CPU per Worker request,
# 30 ms wall time per Durable Object request, 3 registered learners per active one, 2 MB storage each.
# `current` = design as written (legacy session lane at 30% share kept awake through sessions,
# D1 token read + write per request, alarms for every learner). `rec` = recommended changes.
# Hosted agent per learner-month (cached): Haiku 5.5 $0.31, Sonnet 5.5 $5.36, Opus 5.5 $10.72; 25% of actives.
# Cloudflare Workers Paid prices, read 2026-12-01
BASE=5
def over(x,inc,price_per): return max(0,x-inc)*price_per
def cf(active, d):
    reg = active*3            # registered learners incl. idle
    mcp = 325*active
    web = 56*active           # 48 api + 8 ws upgrades
    wreq = mcp + web
    cpu = wreq*8              # ms
    # DO requests
    doreq = mcp*(2 if d['legacy_hop'] else 1)*1.0 + 48*active + d['alarms']*(reg if d['alarm_all'] else active*0.3)
    if d['legacy_hop']: doreq = mcp + mcp*d['legacy_share'] + 48*active + d['alarms']*(reg if d['alarm_all'] else active*0.3)
    # duration GB-s: 30ms per DO request * 0.125GB
    dur = doreq*0.03*0.125
    if d['legacy_hop']: dur += active*d['legacy_share']*13*0.5*3600*0.125   # open SSE stream in session object
    checks = 195*active; other = 130*active
    roww = checks*d['rows_check'] + other*d['rows_other'] + d['setalarm']*active + d['alarms']*(reg if d['alarm_all'] else active*0.3)*2
    rowr = (mcp+48*active)*10 + d['alarms']*(reg if d['alarm_all'] else active*0.3)*5
    stor_gb = reg*0.002 + active*0.25*0.003
    # D1
    d1r = mcp*2*d['d1_per_req'] + reg*24*30*d['sweep_rows']
    d1w = mcp*2*d['d1_write_per_req'] + (checks+other)*d['d1_mirror']*2
    kvr = mcp*d['kv_per_req']
    c = {}
    c['base']=BASE
    c['workers_req']=over(wreq,10e6,0.30/1e6)
    c['workers_cpu']=over(cpu,30e6,0.02/1e6)
    c['do_req']=over(doreq,1e6,0.15/1e6)
    c['do_dur']=over(dur,400e3,12.50/1e6)
    c['do_rows_w']=over(roww,50e6,1/1e6)
    c['do_rows_r']=over(rowr,25e9,0.001/1e6)
    c['do_storage']=over(stor_gb,5,0.20)
    c['d1']=over(d1r,25e9,0.001/1e6)+over(d1w,50e6,1/1e6)
    c['kv']=over(kvr,10e6,0.50/1e6)
    c['total']=sum(c.values())
    return c
current=dict(legacy_hop=True,legacy_share=0.3,alarms=20,alarm_all=True,rows_check=12,rows_other=6,setalarm=325,d1_per_req=1,d1_write_per_req=1,sweep_rows=0,d1_mirror=1,kv_per_req=0)
rec=dict(legacy_hop=False,legacy_share=0,alarms=20,alarm_all=False,rows_check=7,rows_other=4,setalarm=20,d1_per_req=0,d1_write_per_req=0,sweep_rows=0,d1_mirror=0,kv_per_req=0.4)
def llm(active, per): return active*0.25*per
import json
print('N | current CF | rec CF | breakdown current | breakdown rec')
for n in [1e3,1e4,1e5,1e6]:
    a=cf(n,current); b=cf(n,rec)
    print(int(n), round(a['total'],2), round(b['total'],2))
    print('  cur', {k:round(v,2) for k,v in a.items()})
    print('  rec', {k:round(v,2) for k,v in b.items()})
    print('  llm haiku', round(llm(n,0.31),0), 'sonnet', round(llm(n,5.36),0), 'sonnet nocache', round(llm(n,21.45),0))
