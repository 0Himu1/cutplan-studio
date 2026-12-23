begin;

-- Accept the optional cabinet settings the calculator already supports, plus shoe racks, preview
-- contents and drawing layout. Every setting is optional: snapshots valid before stay valid.
-- The application validates full geometry before saving; this is the structural allowlist behind it.
create function public.cutplan_num_between(v jsonb,low numeric,high numeric) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='number' then (v#>>'{}')::numeric between low and high else false end;
$$;
create function public.cutplan_only_keys(v jsonb,allowed text[]) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='object' then not exists(select 1 from jsonb_object_keys(v) k where k<>all(allowed)) else false end;
$$;
create function public.cutplan_one_of(v jsonb,allowed text[]) returns boolean
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='string' then v#>>'{}'=any(allowed) else false end;
$$;
revoke all on function public.cutplan_num_between(jsonb,numeric,numeric),public.cutplan_only_keys(jsonb,text[]),public.cutplan_one_of(jsonb,text[]) from public,anon,authenticated;
grant execute on function public.cutplan_num_between(jsonb,numeric,numeric),public.cutplan_only_keys(jsonb,text[]),public.cutplan_one_of(jsonb,text[]) to service_role;

create or replace function public.cutplan_valid_compartments(p jsonb, depth integer default 0) returns boolean
language plpgsql immutable set search_path='' as $$
declare c jsonb; s jsonb; d jsonb; k text;
begin
 if depth>3 or jsonb_typeof(p) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p) not between 1 and 6 then return false; end if;
 if (select count(distinct v->>'id') from jsonb_array_elements(p) v)<>jsonb_array_length(p) then return false; end if;
 for c in select value from jsonb_array_elements(p) loop
  if not public.cutplan_only_keys(c,array['doorCount','id','sections','widthMm','doorType','doorKind','hingeSide','handleType','faceDivisions','faceColumns','cableOutlet']) then return false; end if;
  if not (c ?& array['doorCount','id','sections','widthMm']) then return false; end if;
  if jsonb_typeof(c->'id') is distinct from 'string' or c->>'id' !~ '^[a-zA-Z0-9_-]{1,32}$' then return false; end if;
  if not public.cutplan_num_between(c->'widthMm',0,100000) or not public.cutplan_num_between(c->'doorCount',0,2) then return false; end if;
  if mod((c->>'doorCount')::numeric,1)<>0 then return false; end if;
  -- Door and face options belong to the main compartments only.
  if depth>0 and c ?| array['doorType','doorKind','hingeSide','handleType','faceDivisions','faceColumns','cableOutlet'] then return false; end if;
  if c ? 'doorType' and not public.cutplan_one_of(c->'doorType',array['slab','shaker','grooved','mirror','glass-alu','glass-wood','none']) then return false; end if;
  if c ? 'doorKind' and not public.cutplan_one_of(c->'doorKind',array['hinged','sliding','lift-up','drop-down','tilt-out']) then return false; end if;
  if c ? 'hingeSide' and not public.cutplan_one_of(c->'hingeSide',array['left','right']) then return false; end if;
  if c ? 'handleType' and not public.cutplan_one_of(c->'handleType',array['knob','bar','profile','push','none']) then return false; end if;
  if c ? 'faceDivisions' and not public.cutplan_num_between(c->'faceDivisions',2,5) then return false; end if;
  if c ? 'faceColumns' and not public.cutplan_num_between(c->'faceColumns',2,3) then return false; end if;
  if c ? 'cableOutlet' and c->'cableOutlet'<>'true'::jsonb then return false; end if;
  if jsonb_typeof(c->'sections') is distinct from 'array' then return false; end if;
  if jsonb_array_length(c->'sections') not between 1 and 8 or (select count(distinct v->>'id') from jsonb_array_elements(c->'sections') v)<>jsonb_array_length(c->'sections') then return false; end if;
  for s in select value from jsonb_array_elements(c->'sections') loop
   if not public.cutplan_only_keys(s,array['children','drawers','external','heightMm','id','rodOffsetMm','shelfCount','shelfMode','slideClearanceMm','type',
     'shelfMaterial','shelfLoad','doorType','openFront','doorBreak','appliance','lit','litShelves','rack','contents']) then return false; end if;
   if not (s ?& array['children','drawers','external','heightMm','id','rodOffsetMm','shelfCount','shelfMode','slideClearanceMm','type']) then return false; end if;
   if jsonb_typeof(s->'id') is distinct from 'string' or s->>'id' !~ '^[a-zA-Z0-9_-]{1,32}$' or coalesce(s->>'type','') not in ('open','shelf','hanging','drawer','divider') or coalesce(s->>'shelfMode','') not in ('fixed','adjustable') or jsonb_typeof(s->'external') is distinct from 'boolean' then return false; end if;
   foreach k in array array['heightMm','rodOffsetMm'] loop
    if not public.cutplan_num_between(s->k,0,100000) then return false; end if;
   end loop;
   if not public.cutplan_num_between(s->'shelfCount',0,20) or not public.cutplan_num_between(s->'slideClearanceMm',0,30) then return false; end if;
   if mod((s->>'shelfCount')::numeric,1)<>0 then return false; end if;
   if depth>0 and s ?| array['doorType','openFront','doorBreak','appliance','lit','litShelves'] then return false; end if;
   if s ? 'shelfMaterial' and not public.cutplan_one_of(s->'shelfMaterial',array['board','glass']) then return false; end if;
   if s ? 'shelfLoad' and not public.cutplan_one_of(s->'shelfLoad',array['light','general','books']) then return false; end if;
   if s ? 'doorType' and not public.cutplan_one_of(s->'doorType',array['slab','shaker','grooved','mirror','glass-alu','glass-wood']) then return false; end if;
   if s ? 'appliance' and (s->>'type'<>'open' or not public.cutplan_one_of(s->'appliance',array['oven','compact-oven','microwave','fridge-freezer','fridge','dishwasher'])) then return false; end if;
   foreach k in array array['openFront','doorBreak'] loop
    if s ? k and jsonb_typeof(s->k)<>'boolean' then return false; end if;
   end loop;
   foreach k in array array['lit','litShelves'] loop
    if s ? k and s->k<>'true'::jsonb then return false; end if;
   end loop;
   if s ? 'rack' and (s->>'type'<>'shelf' or not public.cutplan_only_keys(s->'rack',array['frontMm','gapMm'])
     or not public.cutplan_num_between(s->'rack'->'frontMm',40,150) or not public.cutplan_num_between(s->'rack'->'gapMm',80,600)) then return false; end if;
   if s ? 'contents' and not public.cutplan_one_of(s->'contents',array['clothes','shoes','boxes','pillows','folded','books','organiser']) then return false; end if;
   if jsonb_typeof(s->'drawers') is distinct from 'array' or jsonb_typeof(s->'children') is distinct from 'array' then return false; end if;
   if jsonb_array_length(s->'drawers')>6 or (s->>'type'='drawer' and jsonb_array_length(s->'drawers')=0) or (select count(distinct v->>'id') from jsonb_array_elements(s->'drawers') v)<>jsonb_array_length(s->'drawers') then return false; end if;
   for d in select value from jsonb_array_elements(s->'drawers') loop
    if not public.cutplan_only_keys(d,array['depthMm','heightMm','id','files']) or not (d ?& array['depthMm','heightMm','id']) then return false; end if;
    if jsonb_typeof(d->'id') is distinct from 'string' or d->>'id' !~ '^[a-zA-Z0-9_-]{1,32}$' then return false; end if;
    if not public.cutplan_num_between(d->'heightMm',50,100000) or not public.cutplan_num_between(d->'depthMm',0,100000) then return false; end if;
    if d ? 'files' and d->'files'<>'true'::jsonb then return false; end if;
   end loop;
   if s->>'type'='divider' then
    if not public.cutplan_valid_compartments(s->'children',depth+1) then return false; end if;
   elsif jsonb_array_length(s->'children')<>0 then return false;
   end if;
  end loop;
 end loop;
 return true;
end; $$;

-- Panel materials for split backs, framed sides, wall compositions and measured edge bands.
alter function public.cutplan_valid_panel_overrides(jsonb) rename to cutplan_valid_panel_overrides_v14;
create function public.cutplan_valid_panel_overrides(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare pair record; band record; local text; core jsonb;
begin
 if jsonb_typeof(p) is distinct from 'object' then return false; end if;
 if (select count(*) from jsonb_object_keys(p))>256 then return false; end if;
 for pair in select * from jsonb_each(p) loop
  if jsonb_typeof(pair.value) is distinct from 'object' then return false; end if;
  core:=pair.value-'edgeThicknessMm';
  if pair.value ? 'edgeThicknessMm' then
   if not public.cutplan_only_keys(pair.value->'edgeThicknessMm',array['top','bottom','left','right']) then return false; end if;
   for band in select * from jsonb_each(pair.value->'edgeThicknessMm') loop
    if not public.cutplan_num_between(band.value,0.0001,5) or not coalesce(pair.value->'edges' ? band.key,false) then return false; end if;
   end loop;
  end if;
  local:=regexp_replace(pair.key,'^cabinet/(upper|left|right)-','cabinet/');
  if local ~ '^cabinet/side-(left|right)/(front|rear|lower|upper)$'
    or local ~ '^cabinet/layout/([a-zA-Z0-9_-]{1,32}/){1,12}(partition|separator|shelf-([1-9]|1[0-9]|20)|door-[12]|bottom|left|right|back|front|face)$'
    or local ~ '^cabinet/(side-left|side-right|top|bottom|back|back-([1-9]|1[0-9])|plinth-front|plinth-rear|plinth-rail-[1-6]|shelf-([1-9]|1[0-9]|20)|door-[12])$' then
   if not public.cutplan_valid_panel_overrides_v14(jsonb_build_object('cabinet/shelf-1',core)) then return false; end if;
  elsif not public.cutplan_valid_panel_overrides_v14(jsonb_build_object(pair.key,core)) then return false;
  end if;
 end loop;
 return true;
end; $$;
revoke all on function public.cutplan_valid_panel_overrides(jsonb) from public,anon,authenticated;
grant execute on function public.cutplan_valid_panel_overrides(jsonb) to service_role;

create function public.cutplan_valid_cabinet_options(c jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare o jsonb; side text; item record;
 styles text[]:=array['open','slab','shaker','grooved','glass-alu','glass-wood','mirror'];
begin
 if c ? 'mounting' and not public.cutplan_one_of(c->'mounting',array['floor','wall']) then return false; end if;
 if c ? 'elevationMm' and not public.cutplan_num_between(c->'elevationMm',0,3000) then return false; end if;
 if c ? 'wallSubstrate' and not public.cutplan_one_of(c->'wallSubstrate',array['unknown','masonry','concrete','stud']) then return false; end if;
 if c ? 'fixingNotes' then
  if jsonb_typeof(c->'fixingNotes')<>'string' then return false; end if;
  if char_length(c->>'fixingNotes')>240 or c->>'fixingNotes' ~ '[[:cntrl:]]' then return false; end if;
 end if;
 if c ? 'backSetbackMm' and not public.cutplan_num_between(c->'backSetbackMm',0,150) then return false; end if;
 if c ? 'hingeSide' and not public.cutplan_one_of(c->'hingeSide',array['left','right']) then return false; end if;
 if c ? 'handleType' and not public.cutplan_one_of(c->'handleType',array['knob','bar','profile','push','none']) then return false; end if;
 if c ? 'backFitting' and not public.cutplan_one_of(c->'backFitting',array['flush','groove']) then return false; end if;
 if c ? 'grooveDepthMm' and not public.cutplan_num_between(c->'grooveDepthMm',3,12) then return false; end if;
 if c ? 'grooveOffsetMm' and not public.cutplan_num_between(c->'grooveOffsetMm',0,100) then return false; end if;
 if c ? 'edgeBandDeduct' and jsonb_typeof(c->'edgeBandDeduct')<>'boolean' then return false; end if;
 if c ? 'slideSystem' and not public.cutplan_one_of(c->'slideSystem',array['side-mount','undermount']) then return false; end if;
 if c ? 'topStyle' and not public.cutplan_one_of(c->'topStyle',array['panel','rails']) then return false; end if;
 if c ? 'corniceMm' and not public.cutplan_num_between(c->'corniceMm',30,180) then return false; end if;
 foreach side in array array['glassTop','glassSides','arch'] loop
  if c ? side and c->side<>'true'::jsonb then return false; end if;
 end loop;
 if c ? 'topOverhang' then
  o:=c->'topOverhang';
  if not public.cutplan_only_keys(o,array['sideMm','frontMm']) or not public.cutplan_num_between(o->'sideMm',0,60) or not public.cutplan_num_between(o->'frontMm',0,60) then return false; end if;
 end if;
 if c ? 'basin' then
  o:=c->'basin';
  if not public.cutplan_only_keys(o,array['widthMm','depthMm','heightMm']) or not public.cutplan_num_between(o->'widthMm',300,2000)
    or not public.cutplan_num_between(o->'depthMm',300,700) or not public.cutplan_num_between(o->'heightMm',20,250) then return false; end if;
 end if;
 if c ? 'legs' then
  o:=c->'legs';
  if not public.cutplan_only_keys(o,array['section','sizeMm','insetMm','material','stretcher']) or not public.cutplan_one_of(o->'section',array['square','round','caster'])
    or not public.cutplan_num_between(o->'sizeMm',20,100) or not public.cutplan_num_between(o->'insetMm',0,150)
    or not public.cutplan_one_of(o->'material',array['steel','timber']) or not public.cutplan_one_of(o->'stretcher',array['none','perimeter','cross']) then return false; end if;
 end if;
 if c ? 'corner' then
  o:=c->'corner';
  if not public.cutplan_only_keys(o,array['side','returnWidthMm','returnDepthMm','layout','returnCompartments']) or not public.cutplan_one_of(o->'side',array['left','right'])
    or not public.cutplan_num_between(o->'returnWidthMm',300,3000)
    or (o ? 'returnDepthMm' and not public.cutplan_num_between(o->'returnDepthMm',250,900))
    or (o ? 'layout' and not public.cutplan_one_of(o->'layout',array['hang-door','hang-open','shelves-hang-open','shelves-hang-doors']))
    or (o ? 'returnCompartments' and not public.cutplan_valid_compartments(o->'returnCompartments')) then return false; end if;
 end if;
 if c ? 'builtIn' then
  o:=c->'builtIn';
  if not public.cutplan_only_keys(o,array['baseHeightMm','liftMm','upper','left','right','counter','backdrop','recessLight']) or not public.cutplan_num_between(o->'baseHeightMm',150,4000)
    or (o ? 'liftMm' and not public.cutplan_num_between(o->'liftMm',0,1800)) or (o ? 'recessLight' and o->'recessLight'<>'true'::jsonb)
    or (o ? 'counter' and not public.cutplan_one_of(o->'counter',array['stone']))
    or (o ? 'backdrop' and not public.cutplan_one_of(o->'backdrop',array['mirror','stone','timber'])) then return false; end if;
  if o ? 'upper' then
   if not public.cutplan_only_keys(o->'upper',array['depthMm','gapMm','bays','shelves','style','loftMm','loftDepthMm','lit','outerStyle'])
     or not public.cutplan_num_between(o->'upper'->'depthMm',150,650) or not public.cutplan_num_between(o->'upper'->'gapMm',100,2400)
     or not public.cutplan_num_between(o->'upper'->'bays',1,6) or not public.cutplan_num_between(o->'upper'->'shelves',0,8)
     or not public.cutplan_one_of(o->'upper'->'style',styles)
     or (o->'upper' ? 'outerStyle' and not public.cutplan_one_of(o->'upper'->'outerStyle',styles))
     or (o->'upper' ? 'loftMm' and not public.cutplan_num_between(o->'upper'->'loftMm',150,1000))
     or (o->'upper' ? 'loftDepthMm' and not public.cutplan_num_between(o->'upper'->'loftDepthMm',150,900))
     or (o->'upper' ? 'lit' and o->'upper'->'lit'<>'true'::jsonb) then return false; end if;
  end if;
  foreach side in array array['left','right'] loop
   if o ? side and (not public.cutplan_only_keys(o->side,array['widthMm','depthMm','style','shelves','lit'])
     or not public.cutplan_num_between(o->side->'widthMm',180,900) or not public.cutplan_num_between(o->side->'depthMm',150,100000)
     or not public.cutplan_num_between(o->side->'shelves',0,12) or not public.cutplan_one_of(o->side->'style',styles||array['rounded','arch','hanging'])
     or (o->side ? 'lit' and o->side->'lit'<>'true'::jsonb)) then return false; end if;
  end loop;
 end if;
 -- Drawing layout: section-cut positions, plan height and moved sheet views. No effect on parts.
 if c ? 'drawings' then
  o:=c->'drawings';
  if not public.cutplan_only_keys(o,array['cutsMm','planMm','sheet','isoSide']) then return false; end if;
  if o ? 'isoSide' and not public.cutplan_one_of(o->'isoSide',array['left','right']) then return false; end if;
  if o ? 'cutsMm' then
   if jsonb_typeof(o->'cutsMm')<>'array' then return false; end if;
   if jsonb_array_length(o->'cutsMm')>6 then return false; end if;
   if exists(select 1 from jsonb_array_elements(o->'cutsMm') v where not public.cutplan_num_between(v,0,100000)) then return false; end if;
  end if;
  if o ? 'planMm' and not public.cutplan_num_between(o->'planMm',0,100000) then return false; end if;
  if o ? 'sheet' then
   if jsonb_typeof(o->'sheet')<>'object' then return false; end if;
   if (select count(*) from jsonb_object_keys(o->'sheet'))>12 then return false; end if;
   for item in select * from jsonb_each(o->'sheet') loop
    if item.key !~ '^[a-z0-9-]{1,24}$' or jsonb_typeof(item.value)<>'array' then return false; end if;
    if jsonb_array_length(item.value)<>2 then return false; end if;
    if exists(select 1 from jsonb_array_elements(item.value) v where not public.cutplan_num_between(v,-2000,2000)) then return false; end if;
   end loop;
  end if;
 end if;
 return true;
end; $$;
revoke all on function public.cutplan_valid_cabinet_options(jsonb) from public,anon,authenticated;
grant execute on function public.cutplan_valid_cabinet_options(jsonb) to service_role;

alter function public.cutplan_valid_project_snapshot(jsonb) rename to cutplan_valid_project_snapshot_v14;
create function public.cutplan_valid_project_snapshot(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare c jsonb; core jsonb;
begin
 if p->>'stage' is distinct from 'cabinet-design' then return public.cutplan_valid_project_snapshot_v14(p); end if;
 c:=p->'cabinet';
 if jsonb_typeof(c) is distinct from 'object' or pg_column_size(p)>131072 then return false; end if;
 if not public.cutplan_valid_cabinet_options(c) then return false; end if;
 core:=c-array['mounting','elevationMm','wallSubstrate','fixingNotes','backSetbackMm','hingeSide','handleType','backFitting','grooveDepthMm','grooveOffsetMm',
  'edgeBandDeduct','slideSystem','topStyle','legs','corner','topOverhang','glassTop','basin','builtIn','arch','glassSides','corniceMm','drawings'];
 -- An open back is a supported construction; the original envelope knew only inset and outside.
 if core->>'backPosition'='none' then core:=jsonb_set(core,'{backPosition}','"inset"'); end if;
 return public.cutplan_valid_project_snapshot_v14(jsonb_set(p,'{cabinet}',core));
end; $$;
revoke all on function public.cutplan_valid_project_snapshot(jsonb) from public,anon,authenticated;
grant execute on function public.cutplan_valid_project_snapshot(jsonb) to service_role;

commit;
