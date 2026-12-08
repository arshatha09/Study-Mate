const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
let currentUser = null;
let subjects = [];
const charts = {};

async function api(path, options={}) {
  const response = await fetch(path, {
    ...options,
    headers: {'Content-Type':'application/json', ...(options.headers || {})}
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.errors?.[0]?.msg || 'Request failed');
  return data;
}

function toast(message) {
  $('#toastText').textContent = message;
  bootstrap.Toast.getOrCreateInstance($('#appToast')).show();
}

function escapeHtml(value='') {
  const div=document.createElement('div');
  div.textContent=value;
  return div.innerHTML;
}

function formObject(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  $$('[type="checkbox"]', form).forEach(input => data[input.name]=input.checked);
  return data;
}

function showError(id, error) {
  $(id).textContent = error.message;
}

function initPasswordToggles() {
  $$('.password-toggle').forEach(button => button.addEventListener('click', () => {
    const input=button.previousElementSibling;
    input.type=input.type==='password'?'text':'password';
    button.querySelector('i').className=input.type==='password'?'bi bi-eye':'bi bi-eye-slash';
  }));
}

async function checkSession() {
  try {
    const { user }=await api('/api/auth/me');
    currentUser=user;
    enterApp();
  } catch {
    $('#landing').classList.remove('d-none');
    $('#appShell').classList.add('d-none');
  }
}

async function enterApp() {
  $('#landing').classList.add('d-none');
  $('#appShell').classList.remove('d-none');
  $('#topUserName').textContent=currentUser.name;
  $('#avatarInitial').textContent=currentUser.name.charAt(0).toUpper();
  $('#welcomeName').textContent=`Welcome back, ${currentUser.name.split(' ')[0]}`;
  await loadSubjects();
  await loadView('dashboard');
}

async function loadSubjects() {
  subjects=(await api('/api/subjects')).subjects;
  if (!subjects.length) {
    try { await api('/api/subjects',{method:'POST',body:JSON.stringify({name:'General'})}); } catch {}
    subjects=(await api('/api/subjects')).subjects;
  }
}

$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const data=formObject(event.target);
    const result=await api('/api/auth/login',{method:'POST',body:JSON.stringify(data)});
    currentUser=result.user;
    bootstrap.Modal.getInstance($('#loginModal')).hide();
    enterApp();
  } catch(error) { showError('#loginError',error); }
});

$('#registerForm').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    const data=formObject(event.target);
    const result=await api('/api/auth/register',{method:'POST',body:JSON.stringify(data)});
    currentUser=result.user;
    bootstrap.Modal.getInstance($('#registerModal')).hide();
    enterApp();
  } catch(error) { showError('#registerError',error); }
});

$('#logoutBtn').addEventListener('click', async () => {
  await api('/api/auth/logout',{method:'POST',body:'{}'});
  location.reload();
});

$('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

function setView(name) {
  $$('.view').forEach(v=>v.classList.remove('active'));
  $(`#${name}View`).classList.add('active');
  $$('.side-nav .nav-link').forEach(v=>v.classList.toggle('active',v.dataset.view===name));
  $('#viewTitle').textContent=name==='brainboost'?'BrainBoost':name[0].toUpper()+name.slice(1);
  $('#sidebar').classList.remove('open');
  loadView(name);
}

$$('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));

async function loadView(name) {
  if (name==='dashboard') return loadDashboard();
  if (name==='timeline') return loadStudy();
  if (name==='tasks') return loadTasks();
  if (name==='reminders') return loadReminders();
  if (name==='exams') return loadExams();
  if (name==='performance') return loadPerformance();
  if (name==='brainboost') return loadBrain();
  if (name==='analytics') return loadAnalytics();
  if (name==='goals') return loadGoals();
  if (name==='profile') return loadProfile();
}

async function loadDashboard() {
  const data=await api('/api/dashboard');
  $('#statStudy').textContent=`${Number(data.summary.study_hours||0).toFixed(1)}h`;
  $('#statCompleted').textContent=data.summary.completed_tasks||0;
  $('#statPending').textContent=data.summary.pending_tasks||0;
  $('#statExams').textContent=data.summary.upcoming_exams||0;
  $('#todayTasks').innerHTML=data.todayTasks.length?data.todayTasks.map(t=>`
    <div class="today-item"><span>${escapeHtml(t.title)}</span><span class="priority ${t.priority}">${t.priority}</span></div>`).join(''):'<div class="empty-state">No tasks due today.</div>';
  drawChart('weeklyChart','bar',
    data.weeklyStudy.map(r=>r.date),
    [{label:'Study hours',data:data.weeklyStudy.map(r=>r.hours),backgroundColor:'#6657d9',borderRadius:7}]
  );
  drawChart('subjectChart','doughnut',
    data.subjectMarks.map(r=>r.name),
    [{data:data.subjectMarks.map(r=>r.marks),backgroundColor:['#6657d9','#7ba9ed','#62bd91','#f1ae67','#c98ac8']}]
  );
  const rec=await api('/api/recommendations');
  $('#dashboardSuggestions').innerHTML=rec.suggestions.map(s=>`<div class="suggestion-item">${escapeHtml(s)}</div>`).join('');
}

function drawChart(id,type,labels,datasets,options={}) {
  if (charts[id]) charts[id].destroy();
  const ctx=$(`#${id}`);
  if (!ctx) return;
  charts[id]=new Chart(ctx,{
    type,
    data:{labels,datasets},
    options:{responsive:true,maintainAspectRatio:true,plugins:{legend:{display:type==='doughnut'}},...options}
  });
}

async function loadStudy() {
  const {sessions}=await api('/api/study');
  $('#studyList').innerHTML=sessions.length?sessions.map(s=>`
    <div class="data-card"><div><strong>${escapeHtml(s.topic)}</strong><small>${escapeHtml(s.subject_name||'General')} · ${s.session_date} · ${s.start_time}-${s.end_time}</small></div>
    <div class="data-actions"><button onclick="toggleStudy(${s.id},${s.completed?0:1})" title="Toggle complete"><i class="bi bi-${s.completed?'check-circle-fill':'circle'}"></i></button><button onclick="editRecord('study',${JSON.stringify(s).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/study/${s.id}','Study session')"><i class="bi bi-trash"></i></button></div></div>`).join(''):'<div class="panel empty-state">No study sessions scheduled.</div>';
}

async function toggleStudy(id,completed) {
  const {sessions}=await api('/api/study');
  const s=sessions.find(x=>x.id===id);
  await api(`/api/study/${id}`,{method:'PUT',body:JSON.stringify({...s,subject_id:s.subject_id,completed})});
  loadStudy();
}

async function loadTasks() {
  const status=$('#taskStatus').value||'',priority=$('#taskPriority').value||'';
  const params=new URLSearchParams(); if(status)params.set('status',status); if(priority)params.set('priority',priority);
  const {tasks}=await api(`/api/tasks?${params}`);
  $('#taskList').innerHTML=tasks.length?tasks.map(t=>`
    <div class="data-card"><div><strong>${t.completed?'✓ ':''}${escapeHtml(t.title)}</strong><small>${escapeHtml(t.subject_name||'General')} · ${t.due_date||'No due date'} ${t.due_time||''}</small></div>
    <div class="data-actions"><span class="priority ${t.priority}">${t.priority}</span><button onclick="toggleTask(${t.id},${t.completed?0:1})"><i class="bi bi-${t.completed?'check-circle-fill':'circle'}"></i></button><button onclick="editRecord('task',${JSON.stringify(t).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/tasks/${t.id}','Task')"><i class="bi bi-trash"></i></button></div></div>`).join(''):'<div class="panel empty-state">No tasks match this filter.</div>';
}

async function toggleTask(id,completed) {
  const {tasks}=await api('/api/tasks');
  const t=tasks.find(x=>x.id===id);
  await api(`/api/tasks/${id}`,{method:'PUT',body:JSON.stringify({...t,completed})});
  loadTasks(); loadDashboard();
}

$('#taskStatus').addEventListener('change',loadTasks);
$('#taskPriority').addEventListener('change',loadTasks);

async function loadReminders() {
  const {reminders}=await api('/api/reminders');
  $('#reminderList').innerHTML=reminders.length?reminders.map(r=>`
    <div class="data-card"><div><strong>${escapeHtml(r.title)}</strong><small>${r.reminder_type} · ${r.reminder_at}</small></div><div class="data-actions"><button onclick="editRecord('reminder',${JSON.stringify(r).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/reminders/${r.id}','Reminder')"><i class="bi bi-trash"></i></button></div></div>`).join(''):'<div class="panel empty-state">No reminders yet.</div>';
}

async function loadExams() {
  const {examinations}=await api('/api/examinations');
  $('#examList').innerHTML=examinations.length?examinations.map(e=>{
    const diff=Math.max(0,new Date(e.exam_date)-new Date());
    const days=Math.floor(diff/86400000),hours=Math.floor(diff%86400000/3600000);
    return `<div class="data-card"><div><strong>${escapeHtml(e.name)}</strong><small>${e.exam_date} · ${e.preparation_status?.replace('_',' ')}</small></div><div class="d-flex align-items-center gap-3"><span class="countdown">${days}d ${hours}h left</span><div class="progress" style="width:100px;height:7px"><div class="progress-bar" style="width:${e.preparation_percent}%"></div></div><div class="data-actions"><button onclick="editRecord('exam',${JSON.stringify(e).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/examinations/${e.id}','Examination')"><i class="bi bi-trash"></i></button></div></div></div>`;
  }).join(''):'<div class="panel empty-state">No examinations scheduled.</div>';
}

async function loadPerformance() {
  const {marks}=await api('/api/marks');
  const grouped={};
  marks.forEach(m=>grouped[m.subject_name]=(grouped[m.subject_name]||[]).concat(Number(m.total_marks)));
  drawChart('performanceChart','line',
    Object.keys(grouped),
    [{label:'Average marks',data:Object.keys(grouped).map(k=>grouped[k].reduce((a,b)=>a+b,0)/grouped[k].length),borderColor:'#6657d9',backgroundColor:'#6657d9',tension:.35}]
  );
  const rec=await api('/api/recommendations');
  $('#recommendationList').innerHTML=rec.suggestions.map(s=>`<div class="suggestion-item">${escapeHtml(s)}</div>`).join('');
  $('#marksList').innerHTML=marks.length?marks.map(m=>`
    <div class="data-card"><div><strong>${escapeHtml(m.subject_name)}</strong><small>${m.record_date} · Target ${m.target_marks||0}</small></div><div class="d-flex align-items-center gap-3"><strong>${m.total_marks} marks</strong><div class="data-actions"><button onclick="editRecord('mark',${JSON.stringify(m).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/marks/${m.id}','Mark')"><i class="bi bi-trash"></i></button></div></div></div>`).join(''):'<div class="panel empty-state">No academic marks recorded.</div>';
}

async function loadBrain() {
  const data=await api('/api/brain');
  const attempts=data.attempts||[];
  const correct=attempts.reduce((n,a)=>n+Number(a.correct_answers||0),0);
  const total=attempts.reduce((n,a)=>n+Number(a.total_questions||0),0);
  const accuracy=total?Math.round(correct/total*100):0;
  const best=attempts.length?Math.max(...attempts.map(a=>Number(a.score||0))):0;
  $('#brainStats').innerHTML=`
    <div class="col-sm-6 col-xl-3"><div class="stat-card"><div class="stat-icon purple"><i class="bi bi-lightning"></i></div><div><small>Exercises</small><strong>${attempts.length}</strong></div></div></div>
    <div class="col-sm-6 col-xl-3"><div class="stat-card"><div class="stat-icon green"><i class="bi bi-check2"></i></div><div><small>Correct</small><strong>${correct}</strong></div></div></div>
    <div class="col-sm-6 col-xl-3"><div class="stat-card"><div class="stat-icon blue"><i class="bi bi-percent"></i></div><div><small>Accuracy</small><strong>${accuracy}%</strong></div></div></div>
    <div class="col-sm-6 col-xl-3"><div class="stat-card"><div class="stat-icon orange"><i class="bi bi-trophy"></i></div><div><small>Best score</small><strong>${best}</strong></div></div></div>`;
  $('#exerciseGrid').innerHTML=data.exercises.map(e=>`
    <div class="col-sm-6 col-lg-4 col-xl-3"><div class="exercise-card"><i class="bi ${e.category==='memory'?'bi-grid':(e.category==='concentration'?'bi-bullseye':'bi-puzzle')}"></i><h5 class="mt-3">${escapeHtml(e.name)}</h5><p class="text-muted small">${escapeHtml(e.description||'Practice activity')}</p><div class="d-flex gap-1 mb-3">${['easy','medium','hard'].map(d=>`<span class="priority ${d==='easy'?'low':(d==='medium'?'medium':'high')}">${d}</span>`).join('')}</div><button class="btn btn-sm btn-outline-primary" onclick="startExercise(${e.id},'${escapeHtml(e.name)}')">Start practice</button></div></div>`).join('');
}

async function startExercise(id,name) {
  const questions=5;
  let correct=0;
  const difficulty=confirm(`Start ${name} with Hard difficulty?\n\nChoose Cancel for Easy/Medium practice mode.`)?'hard':'easy';
  for(let i=1;i<=questions;i++){
    const a=Math.floor(Math.random()*9)+1,b=Math.floor(Math.random()*9)+1;
    const answer=prompt(`Practice ${i}/${questions}: What is ${a} + ${b}?`);
    if(answer!==null&&Number(answer)===(a+b))correct++;
  }
  await api('/api/brain',{method:'POST',body:JSON.stringify({exercise_id:id,difficulty,score:correct*20,correct_answers:correct,total_questions:questions,duration_seconds:120})});
  toast(`Practice complete: ${correct}/${questions} correct`);
  loadBrain();
}

async function loadAnalytics() {
  const from=$('#analyticsFrom').value||new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  const to=$('#analyticsTo').value||new Date().toISOString().slice(0,10);
  const data=await api(`/api/analytics?from=${from}&to=${to}`);
  drawChart('analyticsStudyChart','line',data.study.map(r=>r.date),[{label:'Study hours',data:data.study.map(r=>r.hours),borderColor:'#6657d9',backgroundColor:'rgba(102,87,217,.12)',fill:true,tension:.35}]);
  drawChart('analyticsTaskChart','doughnut',['Completed','Pending'],[{data:[Number(data.tasks.completed||0),Number(data.tasks.pending||0)],backgroundColor:['#62bd91','#f1ae67']}]);
}
$('#analyticsFrom').addEventListener('change',loadAnalytics);
$('#analyticsTo').addEventListener('change',loadAnalytics);

async function loadGoals() {
  const {goals}=await api('/api/goals');
  $('#goalList').innerHTML=goals.length?goals.map(g=>{
    const pct=Math.min(100,Math.round(Number(g.current_value)/Math.max(1,Number(g.target_value))*100));
    return `<div class="data-card"><div><strong>${escapeHtml(g.title)}</strong><small>${g.goal_date} · ${g.current_value}/${g.target_value} ${g.unit}</small></div><div class="d-flex align-items-center gap-3"><div class="goal-progress"><div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div><small>${pct}% complete</small></div><div class="data-actions"><button onclick="editRecord('goal',${JSON.stringify(g).replace(/"/g,'&quot;')})"><i class="bi bi-pencil"></i></button><button onclick="deleteRecord('/api/goals/${g.id}','Goal')"><i class="bi bi-trash"></i></button></div></div></div>`;
  }).join(''):'<div class="panel empty-state">No goals added for today.</div>';
}

async function loadProfile() {
  const {user}=await api('/api/auth/me');
  $('#profileForm').innerHTML=`
    <div class="col-md-6"><label class="form-label">Full name</label><input class="form-control" name="name" value="${escapeHtml(user.name)}" required></div>
    <div class="col-md-6"><label class="form-label">Email</label><input class="form-control" value="${escapeHtml(user.email)}" disabled></div>
    <div class="col-md-6"><label class="form-label">College</label><input class="form-control" name="college" value="${escapeHtml(user.college||'')}"></div>
    <div class="col-md-6"><label class="form-label">Department</label><input class="form-control" name="department" value="${escapeHtml(user.department||'')}"></div>
    <div class="col-md-6"><label class="form-label">Year of study</label><input class="form-control" name="year_of_study" value="${escapeHtml(user.year_of_study||'')}"></div>
    <div class="col-md-6"><label class="form-label">Preferred study hours</label><input type="number" min="0" max="24" step=".5" class="form-control" name="preferred_study_hours" value="${user.preferred_study_hours||3}"></div>
    <div class="col-12"><button class="btn btn-primary">Save profile</button></div>`;
}

$('#profileForm').addEventListener('submit',async event=>{
  event.preventDefault();
  await api('/api/auth/profile',{method:'PUT',body:JSON.stringify(formObject(event.target))});
  currentUser.name=new FormData(event.target).get('name');$('#topUserName').textContent=currentUser.name;toast('Profile updated');
});
$('#passwordForm').addEventListener('submit',async event=>{
  event.preventDefault();
  try{await api('/api/auth/password',{method:'PUT',body:JSON.stringify(formObject(event.target))});event.target.reset();toast('Password changed');}
  catch(error){toast(error.message);}
});

const formConfigs={
  study:{title:'Study session',endpoint:'/api/study',fields:[
    ['topic','text','Topic'],['subject_id','select','Subject'],['session_date','date','Date'],['start_time','time','Start'],['end_time','time','End'],['priority','select','Priority'],['description','textarea','Description']]},
  task:{title:'Task or assignment',endpoint:'/api/tasks',fields:[
    ['title','text','Title'],['subject_id','select','Subject'],['task_type','select','Type'],['priority','select','Priority'],['due_date','date','Due date'],['due_time','time','Due time'],['description','textarea','Description']]},
  reminder:{title:'Reminder',endpoint:'/api/reminders',fields:[
    ['title','text','Title'],['reminder_type','select','Reminder type'],['reminder_at','datetime-local','Reminder date and time'],['notes','textarea','Notes']]},
  exam:{title:'Examination',endpoint:'/api/examinations',fields:[
    ['name','text','Exam name'],['subject_id','select','Subject'],['exam_date','datetime-local','Exam date'],['syllabus','textarea','Syllabus'],['important_topics','textarea','Important topics'],['preparation_status','select','Preparation status'],['preparation_percent','number','Preparation percent']]},
  mark:{title:'Academic marks',endpoint:'/api/marks',fields:[
    ['subject_id','select','Subject'],['internal_marks','number','Internal assessment'],['assignment_marks','number','Assignments'],['test_marks','number','Test marks'],['examination_marks','number','Examination marks'],['total_marks','number','Total marks'],['target_marks','number','Target marks'],['target_grade','text','Target grade'],['record_date','date','Record date']]},
  goal:{title:'Daily goal',endpoint:'/api/goals',fields:[
    ['title','text','Goal'],['goal_date','date','Date'],['target_value','number','Target'],['current_value','number','Current progress'],['unit','text','Unit']]}
};

$$('[data-form]').forEach(button=>button.addEventListener('click',()=>openForm(button.dataset.form)));

function subjectOptions(value='') {
  return subjects.map(s=>`<option value="${s.id}" ${String(s.id)==String(value)?'selected':''}>${escapeHtml(s.name)}</option>`).join('');
}

function openForm(type,data=null) {
  const config=formConfigs[type];
  $('#crudTitle').textContent=data?'Edit '+config.title:config.title;
  $('#crudForm').innerHTML=config.fields.map(([name,input,label])=>{
    let value=data?.[name]??''; if(name==='record_date'&&!value)value=new Date().toISOString().slice(0,10);if(name==='goal_date'&&!value)value=new Date().toISOString().slice(0,10);
    if(input==='select'){
      let opts='';
      if(name==='subject_id')opts=subjectOptions(value);
      if(name==='priority')opts=['high','medium','low'].map(v=>`<option value="${v}" ${v===value?'selected':''}>${v}</option>`).join('');
      if(name==='task_type')opts=['task','assignment','project'].map(v=>`<option value="${v}" ${v===value?'selected':''}>${v}</option>`).join('');
      if(name==='reminder_type')opts=['study','assignment','exam','revision','goal','custom'].map(v=>`<option value="${v}" ${v===value?'selected':''}>${v}</option>`).join('');
      if(name==='preparation_status')opts=['not_started','in_progress','almost_ready','ready'].map(v=>`<option value="${v}" ${v===value?'selected':''}>${v.replace('_',' ')}</option>`).join('');
      return `<div class="mb-3"><label class="form-label">${label}</label><select class="form-control" name="${name}">${opts}</select></div>`;
    }
    if(input==='textarea')return `<div class="mb-3"><label class="form-label">${label}</label><textarea class="form-control" name="${name}" rows="3">${escapeHtml(value)}</textarea></div>`;
    return `<div class="mb-3"><label class="form-label">${label}</label><input class="form-control" type="${input}" name="${name}" value="${escapeHtml(value)}" ${name==='topic'||name==='title'||name==='name'?'required':''}></div>`;
  }).join('')+`<div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary">Save</button></div>`;
  $('#crudForm').dataset.type=type;
  $('#crudForm').dataset.id=data?.id||'';
  bootstrap.Modal.getOrCreateInstance($('#crudModal')).show();
}

function editRecord(type,data) { openForm(type,data); }

$('#crudForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const type=event.target.dataset.type,data=formObject(event.target),config=formConfigs[type];
  if(event.target.dataset.id)data.id=Number(event.target.dataset.id);
  ['subject_id','preparation_percent','target_marks','internal_marks','assignment_marks','test_marks','examination_marks','total_marks','target_marks','target_value','current_value'].forEach(k=>{if(data[k]!==undefined&&data[k]!=='')data[k]=Number(data[k]);});
  try{
    await api(config.endpoint+(data.id?`/${data.id}`:''),{method:data.id?'PUT':'POST',body:JSON.stringify(data)});
    bootstrap.Modal.getInstance($('#crudModal')).hide();
    toast('Saved successfully');
    loadView(type==='study'? 'timeline':type==='task'?'tasks':type==='exam'?'exams':type==='mark'?'performance':type==='goal'?'goals':'reminders');
  }catch(error){toast(error.message);}
});

async function deleteRecord(path,label) {
  if(!confirm(`Delete this ${label.toLowerCase()}?`))return;
  await api(path,{method:'DELETE',body:'{}'});
  toast(`${label} deleted`);
  const active=$('.view.active').id;
  if(active==='dashboardView')loadDashboard();
  if(active==='timelineView')loadStudy();
  if(active==='tasksView')loadTasks();
  if(active==='remindersView')loadReminders();
  if(active==='examsView')loadExams();
  if(active==='performanceView')loadPerformance();
  if(active==='goalsView')loadGoals();
}

$('#todayDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
initPasswordToggles();
checkSession();
