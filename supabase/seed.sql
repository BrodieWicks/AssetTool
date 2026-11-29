insert into public.inspection_templates(id,name,configuration) values
 ('general','General inspection','{"categories":["general","requires-review"],"brand":"IMPULSE ENGINEERING"}'),
 ('industrial','Industrial asset inspection','{"categories":["asset","general","requires-review"],"brand":"IMPULSE ENGINEERING"}'),
 ('residential','Residential property inspection','{"categories":["building","general","requires-review"],"brand":"IMPULSE ENGINEERING"}'),
 ('construction','Construction defect inspection','{"categories":["workmanship","building","requires-review"],"brand":"IMPULSE ENGINEERING"}')
on conflict(id) do nothing;
