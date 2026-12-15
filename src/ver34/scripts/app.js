<script>
// ----------------------------------------------------
// GLOBAL VARIABLES
// ----------------------------------------------------
const IS_MOBILE_VIEW = window.innerWidth <= 800;
let myTasksViewCache = null; 

// ----------------------------------------------------
// SIDEBAR TOGGLE LOGIC
// ----------------------------------------------------
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) {
    sidebar.classList.toggle('collapsed');
  }
}

// ----------------------------------------------------
// ROUTER
// ----------------------------------------------------
const Router = {
  navigate: function(viewName) {
    const container = document.getElementById('main-content');
    const user = State.getUser();

    if (!IS_MOBILE_VIEW) {
      document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
      const activeBtn = document.getElementById('nav-' + viewName);
      if(activeBtn) activeBtn.classList.add('active');
    }

    if (myTasksViewCache && container.contains(myTasksViewCache)) {
        container.removeChild(myTasksViewCache); 
    }

    container.innerHTML = "";

    if (viewName === 'dashboard') {
        container.innerHTML = `
          <div class="login-glass-card" style="width:100%; max-width:800px; text-align:left; background:white; color:#1e293b; box-shadow:0 4px 6px rgba(0,0,0,0.05);">
            <h1 style="font-size:${IS_MOBILE_VIEW ? '26px' : '40px'}; margin-bottom:10px; color:#0f172a;">Welcome, ${user.displayName}</h1>
            <div style="padding:12px; background:#f1f5f9; border-radius:10px; display:inline-block; margin-top:10px;">
              <strong>Role:</strong> ${user.displayRole || user.role} <span style="margin:0 10px; color:#cbd5e1;">|</span> <strong>ID:</strong> ${user.code}
            </div>
          </div>`;
    } 
    else if (viewName === 'delegate') {
      if (user.role === 'Admin' || (user.role === 'Manager' && State.data.managerAccess)) {
          const tpl = document.getElementById('tpl-delegation');
          if(tpl) {
            container.innerHTML = tpl.innerHTML;
            setTimeout(() => {
                App.loadFormData();
                App.setMinDate(); 
                App.checkFreezeState(); 
                App.initDragDrop(); // NEW: Multi-file Drag & Drop Initialize
                const unit = document.getElementById('recur-unit');
                if(unit) App.handleFrequencyChange(unit);
                const posSelect = document.getElementById('recur-week-pos');
                if(posSelect) posSelect.value = "0";
            }, 50);
          }
      } else {
          container.innerHTML = `<div class="form-container"><h2 style="color:#ef4444">Access Denied</h2><p>Permission required.</p></div>`;
      }
    } 
    else if (viewName === 'master') {
      if (user.role === 'Admin') {
          const tpl = document.getElementById('master-view-container'); 
          if (tpl) {
            container.innerHTML = tpl.innerHTML; 
            setTimeout(() => {
              if (typeof Master !== 'undefined') Master.loadData();
            }, 50);
          }
      } else {
          container.innerHTML = `<div class="form-container"><h2 style="color:red">Unauthorized</h2><p>Admin only area.</p></div>`;
      }
    }
    else if (viewName === 'access') {
      if (user.role === 'Admin') {
          const tpl = document.getElementById('tpl-settings');
          container.innerHTML = tpl.innerHTML;
          setTimeout(() => {
            const toggle = document.getElementById('toggle-manager-access');
            if(toggle) toggle.checked = State.data.managerAccess;
          }, 50);
      } else {
          container.innerHTML = `<div class="form-container"><h2>Access Denied</h2><p>Admin only area.</p></div>`;
      }
    }
    else if (viewName === 'mytasks') {
        if (myTasksViewCache) {
            container.appendChild(myTasksViewCache); 
            myTasksViewCache.style.display = 'block'; 
            if (typeof MyTask !== 'undefined') MyTask.init(); 
        } else {
            container.innerHTML = `<p style='padding:20px; color:red'>Error: View not found. Please reload the page.</p>`;
        }
    }
  }
};

// ----------------------------------------------------
// APP LOGIC
// ----------------------------------------------------
const App = {
  selectedTaskFiles: [], // NEW: Array to store up to 10 files
  selectedCalendarDates: new Set(), 
  allEmployees: [],
  holidays: [], 
  mediaRecorder: null,
  audioChunks: [],
  audioBlob: null,
  isRecordingVoice: false,
  currentViewDate: new Date(), 
  monthSelectedDates: [], 
  yearSelectedDates: [], 

  init: function() {
    const authContainer = document.getElementById('auth-container');
    if(authContainer) authContainer.style.display = 'none';
    if (!IS_MOBILE_VIEW) document.getElementById('app-container').style.display = 'flex';

    const viewInBody = document.getElementById('my-tasks-view');
    if (viewInBody) {
        myTasksViewCache = viewInBody;
        viewInBody.remove(); 
    }

    document.body.classList.add('logged-in');
    this.updateSidebar();
    this.loadFormData();
    
    // DEEP LINKING LOGIC
    const getParam = function(keyName) {
         if(!window.URL_PARAMS) return null;
         const keys = Object.keys(window.URL_PARAMS);
         const matchedKey = keys.find(k => k.toLowerCase().replace(/[\s_]+/g, '') === keyName.toLowerCase().replace(/[\s_]+/g, ''));
         return matchedKey ? window.URL_PARAMS[matchedKey] : null;
    };

    let targetView = 'dashboard';
    const urlTab = getParam('tab') || getParam('tabname');
    
    if (urlTab) {
        const tabLower = urlTab.toLowerCase().replace(/[\s_]+/g, '');
        
        if (tabLower === 'mytasks' || tabLower === 'mytask') {
            targetView = 'mytasks';
            const urlTaskId = getParam('taskid');
            
            if (urlTaskId) {
                // Agar window.MyTask pehle se load nahi hua hai, toh usko initialize kar lein
                if (!window.MyTask) window.MyTask = {}; 
                
                window.MyTask.pendingGoToTask = urlTaskId; 
                window.MyTask.searchQueryId = urlTaskId; // 🚀 Server ko batayega ki sirf yahi task laana hai
                
                // UI load hone ke baad Search Box mein Task ID daal dega
                setTimeout(() => {
                    const searchBox = document.getElementById('task-search-input');
                    if (searchBox) searchBox.value = urlTaskId;
                }, 500);
            }
        } else if (tabLower === 'delegate' || tabLower === 'delegatetask') {
            targetView = 'delegate';
        } else if (tabLower === 'master') {
            targetView = 'master';
        } else if (tabLower === 'settings' || tabLower === 'access') {
            targetView = 'access';
        }
    }

    Router.navigate(targetView);
  },

  // NEW: Drag and Drop Logic
  initDragDrop: function() {
    const zone = document.getElementById('drag-drop-zone');
    const fileInput = document.getElementById('task-file');
    if (!zone || !fileInput) return;

    zone.ondragover = (e) => {
        e.preventDefault();
        zone.style.borderColor = '#4f46e5';
        zone.style.backgroundColor = '#f1f5f9';
    };
    zone.ondragleave = (e) => {
        e.preventDefault();
        zone.style.borderColor = '#cbd5e1';
        zone.style.backgroundColor = '#fafafa';
    };
    zone.ondrop = (e) => {
        e.preventDefault();
        zone.style.borderColor = '#cbd5e1';
        zone.style.backgroundColor = '#fafafa';
        if (e.dataTransfer.files) this.handleFilesSelect(e.dataTransfer.files);
    };
    fileInput.onchange = (e) => {
        if (e.target.files) {
            this.handleFilesSelect(e.target.files);
            e.target.value = ""; 
        }
    };
  },

  handleFilesSelect: function(files) {
      for(let i = 0; i < files.length; i++) {
          if(this.selectedTaskFiles.length < 10) { // Limit to 10
              this.selectedTaskFiles.push(files[i]);
          } else {
              alert("Maximum 10 files allowed.");
              break;
          }
      }
      this.renderTaskFilesPreview();
  },

  renderTaskFilesPreview: function() {
      const list = document.getElementById('file-preview-list');
      if(!list) return;
      list.innerHTML = '';
      this.selectedTaskFiles.forEach((file, index) => {
          list.innerHTML += `<div style="background:#f1f5f9; border:1px solid #cbd5e1; padding:5px 10px; border-radius:4px; font-size:12px; display:flex; align-items:center; gap:8px;">
            <span style="max-width:120px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${file.name}">${file.name}</span>
            <button type="button" style="color:red; border:none; background:none; cursor:pointer;" onclick="App.removeTaskFile(${index})">❌</button>
          </div>`;
      });
  },

  removeTaskFile: function(index) {
      this.selectedTaskFiles.splice(index, 1);
      this.renderTaskFilesPreview();
  },
  // END NEW DRAG/DROP



checkSimilarTasks: function(title) {
      if (!title || title.length < 3) {
          const container = document.getElementById('similar-tasks-container');
          if(container) container.style.display = 'none';
          return;
      }
      API.run('getSimilarTasks', title).then(tasks => {
          const container = document.getElementById('similar-tasks-container');
          if (!container) return;
          if (tasks && tasks.length > 0) {
              container.innerHTML = "<strong>Similar tasks already exist:</strong><br>" + tasks.join("<br>") + "<br><br><em>Please Check if this is a different task before assigning.</em>";
              container.style.display = 'block';
          } else {
              container.style.display = 'none';
          }
      });
  },

  loadFormData: function() {
  API.run('getFormData').then(data => {

    this.allEmployees = data.employees;
    
    // --- UPDATED LOGIC HERE: Sort all employees alphabetically --- 
    if(this.allEmployees && this.allEmployees.length > 0) {
        this.allEmployees.sort((a, b) => {
            if(a.name && b.name) return a.name.localeCompare(b.name);
            return 0;
        });
    }
    // -----------------------------------------------------------

    this.holidays = (data.holidays || []).map(h => {
        if(!h) return null;
        const d = new Date(h);
        if(isNaN(d.getTime())) return null;
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }).filter(h => h);

    State.data.managerAccess = data.managerAccess;
    this.updateSidebar(); 

    const validatorSel = document.getElementById('sel-validator');

    if (validatorSel) {
      validatorSel.innerHTML = '<option value="">Select Validator</option>';
      let validatorList = [];

      if (data.uniqueManagers && data.uniqueManagers.length > 0) {
        validatorList.push(...data.uniqueManagers);
      }

      const mdoDoers = this.allEmployees
        .filter(emp => emp.team === "MDO")
        .map(emp => emp.name);

      validatorList.push(...mdoDoers);
      validatorList = [...new Set(validatorList)].sort();

      validatorList.forEach(val => {
        validatorSel.innerHTML += `<option value="${val}">${val}</option>`;
      });

      const user = State.getUser();

      if (user.role === 'Manager') {
        validatorSel.value = user.name;
        if (validatorSel.value === user.name) {
          validatorSel.disabled = true;
          validatorSel.style.backgroundColor = "#f1f5f9";
          validatorSel.style.cursor = "not-allowed";

          const existingHidden = document.getElementById('hidden-validator-input');
          if (existingHidden) existingHidden.remove();

          const hiddenInput = document.createElement('input');
          hiddenInput.type = 'hidden';
          hiddenInput.name = 'validator';
          hiddenInput.value = user.name;
          hiddenInput.id = 'hidden-validator-input';

          validatorSel.parentNode.insertBefore(hiddenInput, validatorSel.nextSibling);
        }
      }
    }

    this.populateTeams();
  });
},

  updateSidebar: function() {
    const user = State.getUser();
    const managerCanDelegate = State.data.managerAccess;
    const btnDelegate = document.getElementById('nav-delegate');
    const btnSettings = document.getElementById('nav-access');
    const btnMaster = document.getElementById('nav-master');

    if (btnMaster) btnMaster.style.display = (user.role === 'Admin') ? 'flex' : 'none';
    if (btnSettings) btnSettings.style.display = (user.role === 'Admin') ? 'flex' : 'none';

    if (btnDelegate) {
        let showDelegate = false;
        if (user.role === 'Admin') showDelegate = true;
        else if (user.role === 'Manager' && managerCanDelegate) showDelegate = true;
        btnDelegate.style.display = showDelegate ? 'flex' : 'none';
    }
  },

    populateTeams: function() {
    const teamSel = document.getElementById('sel-team');
    if(!teamSel) return; 
    const user = State.getUser();
    teamSel.innerHTML = '<option value="">Select Team</option>';
    let list = this.allEmployees;
    if (user.role === 'Manager') list = list.filter(e => e.manager === user.name);
    
    // --- UPDATED LOGIC HERE: Sort teams alphabetically --- 
    let uniqueTeams = [...new Set(list.map(e => e.team))].sort((a, b) => {
        if(a && b) return a.localeCompare(b);
        return 0;
    });
    // -----------------------------------------------------

    uniqueTeams.forEach(t => teamSel.innerHTML += `<option value="${t}">${t}</option>`);
  },

  filterEmployees: function() {
    const teamVal = document.getElementById('sel-team').value;
    const empSel = document.getElementById('sel-employee');
    const user = State.getUser();
    empSel.innerHTML = '<option value="">Select Employee</option>';
    empSel.disabled = true;
    if (teamVal) {
      let list = this.allEmployees.filter(e => e.team === teamVal);
      if (user.role === 'Manager') list = list.filter(e => e.manager === user.name);
      
      // --- UPDATED LOGIC HERE: Sort filtered employee list alphabetically --- 
      list.sort((a, b) => {
        if(a.name && b.name) return a.name.localeCompare(b.name);
        return 0;
      });
      // ----------------------------------------------------------------------

      list.forEach(e => empSel.innerHTML += `<option value="${e.name}">${e.name}</option>`);
      empSel.disabled = false;
    } else {
        empSel.value = "";
    }
    this.checkFreezeState();
  },
  checkFreezeState: function() {
      const teamVal = document.getElementById('sel-team')?.value;
      const empVal = document.getElementById('sel-employee')?.value;
      const overlay = document.getElementById('right-panel-overlay');
      if (teamVal && empVal) {
          if(overlay) overlay.style.display = 'none';
      } else {
          if(overlay) overlay.style.display = 'flex';
      }
  },

  toggleMode: function(mode) {
      const uiOne = document.getElementById('ui-one-time');
      const uiRecur = document.getElementById('ui-recurring');
      this.setMinDate();

      if (mode === 'Recurring') {
          uiOne.style.display = 'none';
          uiRecur.style.display = 'block';
          
          const oneDate = document.getElementById('date-start-one');
          if(oneDate) { oneDate.value = ""; oneDate.classList.remove('input-error'); }
          document.getElementById('lead-time-one').value = "";
          document.getElementById('calc-end-date-one').value = "--";
          document.getElementById('hidden-end-date-one').value = "";
          
          this.resetPattern(); 
          
          const unitSelect = document.getElementById('recur-unit');
          if(unitSelect) {
              unitSelect.value = 'Day'; 
              this.handleFrequencyChange(unitSelect);
          }
      } else {
          uiOne.style.display = 'block';
          uiRecur.style.display = 'none';
          
          this.resetPattern();
          document.getElementById('recur-start-datetime').value = "";
          document.getElementById('time-duration').value = "";
          document.getElementById('calc-end-time-display').value = "--";
      }
  },
  
  resetForm: function() {
      if(!confirm("Reset form?")) return;
      document.getElementById('delegationForm').reset();
      this.selectedCalendarDates.clear(); 
      this.selectedTaskFiles = []; // Reset files list
      this.renderTaskFilesPreview(); // Empty UI preview
      this.resetPattern();
      this.removeAudio();
      document.getElementById('calc-end-date-one').value = "--";
      document.getElementById('calc-end-time-display').value = "--";
      
      const teamSel = document.getElementById('sel-team');
      if(teamSel) teamSel.value = "";
      this.filterEmployees(); 
      this.setMinDate();
  },

  resetPattern: function() {
    this.selectedCalendarDates.clear(); 
    document.getElementById('recur-start-datetime').value = ""; 
    document.getElementById('time-duration').value = "000:00:00"; 
    document.getElementById('calc-end-time-display').value = "--"; 
    document.getElementById('recur-num').value = 1;
    
    document.getElementById('recur-unit').value = 'Day';
    
    document.getElementById('chk-incl-sat').value = 'Inc'; 
    document.getElementById('chk-incl-sun').value = 'Exc';
    document.querySelectorAll('.week-chk').forEach(c => c.checked = false);
    
    this.monthSelectedDates = [];
    this.yearSelectedDates = [];
    
    const mDisplay = document.getElementById('recur-month-dates-display');
    if(mDisplay) mDisplay.value = "";
    const yDisplay = document.getElementById('recur-year-date-display');
    if(yDisplay) yDisplay.value = "";
    
    document.querySelectorAll('.weekday-circle.active').forEach(el => el.classList.remove('active'));
    
    this.currentViewDate = new Date();
    
    const unitSelect = document.getElementById('recur-unit');
    if(unitSelect) this.handleFrequencyChange(unitSelect);

    this.renderCalendar(); 
  },

  setMinDate: function() {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      const isoNow = now.toISOString().slice(0,16);
      const el1 = document.getElementById('recur-start-datetime');
      const el2 = document.getElementById('date-start-one');
      if(el1) el1.min = isoNow;
      if(el2) el2.min = isoNow;
  },

  updateAnchorFromSelection: function(unit) {
    const startInput = document.getElementById('recur-start-datetime');
    const calcDisplay = document.getElementById('calc-end-time-display');

    if (this.selectedCalendarDates.size === 0) {
        startInput.value = "";
        calcDisplay.value = "--";
        return; 
    }

    const empName = document.getElementById('sel-employee').value;
    const emp = this.allEmployees.find(e => e.name === empName);
    
    let sH = 9, sM = 0, eH = 18, eM = 0;
    let lStartH = 13, lStartM = 0, lEndH = 13, lEndM = 30;

    if (emp) {
        if(emp.shiftStart) [sH, sM] = emp.shiftStart.split(':').map(Number);
        if(emp.shiftEnd)   [eH, eM] = emp.shiftEnd.split(':').map(Number);
        if(emp.lunchStart) {
            [lStartH, lStartM] = emp.lunchStart.split(':').map(Number);
            lEndH = lStartH; 
            lEndM = lStartM + 30;
            if(lEndM >= 60) { lEndH += 1; lEndM -= 60; }
        }
    }

    const shiftStartMin = sH * 60 + sM;
    const shiftEndMin   = eH * 60 + eM;
    const lunchStartMin = lStartH * 60 + lStartM;
    const lunchEndMin   = lEndH * 60 + lEndM;

    const allSelected = [...this.selectedCalendarDates].sort(); 
    const now = new Date();
    const currentTotalMin = now.getHours() * 60 + now.getMinutes();
    
    let candidateDate = new Date(allSelected[0]); 
    
    for (let i = 0; i < allSelected.length; i++) {
        let tempDate = new Date(allSelected[i]);
        let tTime = tempDate.setHours(0,0,0,0);
        let nTime = new Date(now).setHours(0,0,0,0);
        
        if (tTime > nTime) {
            candidateDate = new Date(allSelected[i]); 
            break; 
        } else if (tTime === nTime) {
            if (currentTotalMin < shiftEndMin) {
                candidateDate = new Date(allSelected[i]);
                break;
            }
        }
    }

    const inclSat = document.getElementById('chk-incl-sat')?.value === 'Inc';
    const inclSun = document.getElementById('chk-incl-sun')?.value === 'Inc';

    let isValidDateFound = false;
    let safety = 0;

    while(safety++ < 365) {
        const y = candidateDate.getFullYear();
        const m = String(candidateDate.getMonth() + 1).padStart(2, '0');
        const d = String(candidateDate.getDate()).padStart(2, '0');
        const str = `${y}-${m}-${d}`;
        const day = candidateDate.getDay();

        let isInvalid = false;
        
        const cTime = new Date(candidateDate).setHours(0,0,0,0);
        const nTime = new Date(now).setHours(0,0,0,0);
        if (cTime < nTime) {
            isInvalid = true;
        }

        if (this.holidays.includes(str)) isInvalid = true;
        if (day === 0 && !inclSun) isInvalid = true; 
        if (day === 6 && !inclSat) isInvalid = true; 

        const isToday = (cTime === nTime);
        if (!isInvalid && isToday) {
            if (currentTotalMin >= shiftEndMin) {
                isInvalid = true; 
            }
        }

        if (!isInvalid) {
            isValidDateFound = true;
            break; 
        }

        candidateDate.setDate(candidateDate.getDate() + 1);
    }

    if (!isValidDateFound) return; 

    let finalH = sH;
    let finalM = sM;

    const isToday = candidateDate.toDateString() === now.toDateString();

    if (isToday) {
        if (currentTotalMin < shiftStartMin) {
            finalH = sH; 
            finalM = sM;
        } 
        else if (currentTotalMin >= lunchStartMin && currentTotalMin < lunchEndMin) {
            finalH = lEndH; 
            finalM = lEndM;
        } 
        else {
            finalH = now.getHours();
            finalM = now.getMinutes() + 1; 
            if (finalM >= 60) { 
                finalH++; 
                finalM -= 60; 
            }
        }
    } 
    else {
        finalH = sH; 
        finalM = sM;
    }

    const yOut = candidateDate.getFullYear();
    const mOut = String(candidateDate.getMonth() + 1).padStart(2, '0');
    const dOut = String(candidateDate.getDate()).padStart(2, '0');
    const hOut = String(finalH).padStart(2,'0');
    const minOut = String(finalM).padStart(2,'0');

    startInput.value = `${yOut}-${mOut}-${dOut}T${hOut}:${minOut}`;
    
    this.validateStartInput('recur-start-datetime', true); 
    this.calculateEndTime();
  },

  validateStartInput: function(inputId, skipPastCheck = false) {
      const input = document.getElementById(inputId);
      if(!input.value) return;

      const dateVal = new Date(input.value);
      const now = new Date();
      const nowBuffer = new Date(now.getTime() - 2 * 60000); 

      let isValid = true;
      let errorMsg = "";

      if (!skipPastCheck && dateVal < nowBuffer) {
          isValid = false;
          errorMsg = "Invalid Selection: Start date and time cannot be in the past.";
      }

      const empName = document.getElementById('sel-employee').value;
      const empObj = this.allEmployees.find(e => e.name === empName);

      if (isValid && empObj) {
          let sH = 9, sM = 0, eH = 18, eM = 0;
          if(empObj.shiftStart) [sH, sM] = empObj.shiftStart.split(':').map(Number);
          if(empObj.shiftEnd)   [eH, eM] = empObj.shiftEnd.split(':').map(Number);

          const timeAbs = dateVal.getHours() * 60 + dateVal.getMinutes();
          const startAbs = sH * 60 + sM;
          const endAbs = eH * 60 + eM;

          if (timeAbs < startAbs || timeAbs >= endAbs) {
              isValid = false;
              errorMsg = `Invalid Time: Outside working hours (${empObj.shiftStart} - ${empObj.shiftEnd}).`;
          }
      }

      if (isValid) {
          const day = dateVal.getDay();
          const inclSat = document.getElementById('chk-incl-sat')?.value === 'Inc';
          const inclSun = document.getElementById('chk-incl-sun')?.value === 'Inc';

          if (day === 0 && !inclSun) {
               isValid = false; errorMsg = "Invalid Date: Sunday is excluded.";
          }
          if (day === 6 && !inclSat) {
               isValid = false; errorMsg = "Invalid Date: Saturday is excluded.";
          }

          const y = dateVal.getFullYear();
          const mo = String(dateVal.getMonth()+1).padStart(2,'0');
          const d = String(dateVal.getDate()).padStart(2,'0');
          const dateStr = `${y}-${mo}-${d}`;
          
          if (this.holidays.includes(dateStr)) {
               isValid = false; errorMsg = "Invalid Date: Selected date is a Holiday.";
          }
      }

      if (!isValid) {
          if(!skipPastCheck) alert(errorMsg); 
          
          input.classList.add('input-error');
          if(!skipPastCheck) input.value = ""; 
          
          setTimeout(() => input.classList.remove('input-error'), 2000);
      } else {
          input.classList.remove('input-error');
      }
  },

  onDateTimeChange: function() {
    this.validateStartInput('recur-start-datetime');
    const dtInput = document.getElementById('recur-start-datetime');
    
    if (dtInput.value) {
        const dateVal = new Date(dtInput.value);
        const y = dateVal.getFullYear();
        const m = String(dateVal.getMonth() + 1).padStart(2, '0');
        const d = String(dateVal.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${d}`;
        
        this.selectedCalendarDates.add(dateStr);
        this.refreshWeekUI(); 
    }
    this.renderCalendar();
    this.calculateEndTime();
  },

  refreshWeekUI: function() {
      const unit = document.getElementById('recur-unit').value;
      if (unit !== 'Week') return;

      document.querySelectorAll('.weekday-circle').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.week-chk').forEach(c => c.checked = false);

      this.selectedCalendarDates.forEach(dateStr => {
          const d = new Date(dateStr);
          
          const day = d.getDay();
          const circle = document.querySelector(`.weekday-circle[data-day="${day}"]`);
          if(circle) circle.classList.add('active');

          const weekNum = Math.ceil(d.getDate() / 7);
          const map = {1:'chk-week-first', 2:'chk-week-second', 3:'chk-week-third', 4:'chk-week-fourth', 5:'chk-week-fifth'};
          const chkId = map[weekNum];
          if(chkId) {
             const chk = document.getElementById(chkId);
             if(chk) chk.checked = true;
          }
      });
      this.syncAllCheckbox();
  },

  syncCalendarFromWeekUI: function() {
      const activeDays = [];
      document.querySelectorAll('.weekday-circle.active').forEach(el => {
          activeDays.push(parseInt(el.getAttribute('data-day')));
      });

      const activeWeeks = [];
      if(document.getElementById('chk-week-first').checked) activeWeeks.push(1);
      if(document.getElementById('chk-week-second').checked) activeWeeks.push(2);
      if(document.getElementById('chk-week-third').checked) activeWeeks.push(3);
      if(document.getElementById('chk-week-fourth').checked) activeWeeks.push(4);
      if(document.getElementById('chk-week-fifth').checked) activeWeeks.push(5);

      const y = this.currentViewDate.getFullYear();
      const m = this.currentViewDate.getMonth();
      const daysInMonth = new Date(y, m + 1, 0).getDate();

      for(let d=1; d<=daysInMonth; d++) {
          const str = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
          this.selectedCalendarDates.delete(str);
      }

      for(let d=1; d<=daysInMonth; d++) {
          const dateObj = new Date(y, m, d);
          const day = dateObj.getDay();
          const weekNum = Math.ceil(d / 7);

          if(activeDays.includes(day) && activeWeeks.includes(weekNum)) {
             const str = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
             this.selectedCalendarDates.add(str);
          }
      }
      this.updateAnchorFromSelection('Week');
  },

  calculateSmartEnd: function(startInputId, leadInputId, displayInputId, hiddenInputId) {
      const startInput = document.getElementById(startInputId);
      const leadInput = document.getElementById(leadInputId);
      const display = document.getElementById(displayInputId);
      const hidden = hiddenInputId ? document.getElementById(hiddenInputId) : null;

      if (!startInput.value || !leadInput.value) { 
          display.value = "--"; 
          if(hidden) hidden.value = "";
          return; 
      }

      let current = new Date(startInput.value);
      const parts = leadInput.value.split(':');
      let minsRemaining = ((parseInt(parts[0])||0)*60) + (parseInt(parts[1])||0);
      
      let inclSat, inclSun;
      if (startInputId === 'date-start-one') {
          inclSat = true; inclSun = false;  
      } else {
          inclSat = document.getElementById('chk-incl-sat')?.value === 'Inc';
          inclSun = document.getElementById('chk-incl-sun')?.value === 'Inc';
      }
      
      const empName = document.getElementById('sel-employee').value;
      const emp = this.allEmployees.find(e => e.name === empName);
      
      let sH = 9, sM = 0;
      let eH = 18, eM = 0;
      if(emp && emp.shiftStart && emp.shiftEnd) {
         [sH, sM] = emp.shiftStart.split(':').map(Number);
         [eH, eM] = emp.shiftEnd.split(':').map(Number);
      }
      const shiftStartM = sH * 60 + sM;
      const shiftEndM   = eH * 60 + eM;

      let lunchStartM = null;
      let lunchEndM   = null;
      if (emp && emp.lunchStart) {
        const [lSH, lSM] = emp.lunchStart.split(":").map(Number);
        const ls = lSH * 60 + lSM;
        const le = ls + 30; 
        if (!isNaN(ls) && le < shiftEndM && ls > shiftStartM) {
          lunchStartM = ls; lunchEndM = le;
        }
      }

      let safety = 0;
      while (minsRemaining > 0 && safety++ < 10000) {
          const day = current.getDay(); 
          const y = current.getFullYear();
          const m = String(current.getMonth()+1).padStart(2,'0');
          const d = String(current.getDate()).padStart(2,'0');
          const dateStr = `${y}-${m}-${d}`;
          
          if ((day === 0 && !inclSun) || (day === 6 && !inclSat) || this.holidays.includes(dateStr)) {
              current.setDate(current.getDate() + 1);
              current.setHours(sH, sM, 0, 0);
              continue; 
          }
          let curM = current.getHours() * 60 + current.getMinutes();
          if (curM < shiftStartM) {
              current.setHours(sH, sM, 0, 0);
              curM = shiftStartM;
          }
          if (curM >= shiftEndM) {
              current.setDate(current.getDate() + 1);
              current.setHours(sH, sM, 0, 0);
              continue;
          }
          if (lunchStartM !== null && curM >= lunchStartM && curM < lunchEndM) {
              current.setHours(Math.floor(lunchEndM / 60), lunchEndM % 60, 0, 0);
              continue;
          }
          let nextBoundary = shiftEndM;
          if (lunchStartM !== null && curM < lunchStartM) nextBoundary = lunchStartM;
          const available = nextBoundary - curM;
          
          if (available >= minsRemaining) {
              current.setMinutes(current.getMinutes() + minsRemaining);
              minsRemaining = 0;
          } else {
              current.setMinutes(current.getMinutes() + available);
              minsRemaining -= available;
          }
      }

      const dOut = String(current.getDate()).padStart(2, '0');
      const mOut = String(current.getMonth()+1).padStart(2, '0');
      const yOut = current.getFullYear();
      const hOut = String(current.getHours()).padStart(2, '0');
      const minOut = String(current.getMinutes()).padStart(2, '0');
      display.value = `${dOut}-${mOut}-${yOut} ${hOut}:${minOut}:00`;
      
      if(hidden) {
          const isoLocal = new Date(current.getTime() - (current.getTimezoneOffset() * 60000)).toISOString().slice(0,19);
          hidden.value = isoLocal;
      }
  },

  calculateEndTime: function() {
      this.calculateSmartEnd('recur-start-datetime', 'time-duration', 'calc-end-time-display');
  },

  calculateOneTimeEnd: function() {
      this.calculateSmartEnd('date-start-one', 'lead-time-one', 'calc-end-date-one', 'hidden-end-date-one');
  },

  formatDuration: function(input, callback) {
    let value = input.value.replace(/\D/g, '');
    if (value.length > 7) value = value.substring(0, 7);

    let formatted = '';
    if (value.length > 4) {
        formatted = value.substring(0, value.length - 4) + ':' + value.substring(value.length - 4, value.length - 2) + ':' + value.substring(value.length - 2);
    } else if (value.length > 2) {
        formatted = value.substring(0, value.length - 2) + ':' + value.substring(value.length - 2);
    } else {
        formatted = value;
    }

    input.value = formatted;

    if (typeof callback === "function") {
        callback();
    }
},

  handleFrequencyChange: function(selectEl) {
    const val = selectEl.value;
    const weekUI = document.getElementById('week-checkbox-container');
    const monthInput = document.getElementById('recur-month-dates-display');
    const yearInput = document.getElementById('recur-year-date-display');
    const weekDayRow = document.getElementById('weekday-container');
    const weekPosSelect = document.getElementById('recur-week-pos');
    
    const everyWrapper = document.getElementById('recur-every-wrapper');

    this.monthSelectedDates = [];
    this.yearSelectedDates = [];
    if(monthInput) monthInput.value = "";
    if(yearInput) yearInput.value = "";
    document.querySelectorAll('.weekday-circle.active').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.week-chk').forEach(c => c.checked = false);

    this.selectedCalendarDates.clear(); 
    document.getElementById('calc-end-time-display').value = "--";

    if(weekUI) weekUI.style.display = 'none';
    if(monthInput) monthInput.style.display = 'none';
    if(yearInput) yearInput.style.display = 'none';
    if(weekDayRow) weekDayRow.style.display = 'none';
    if(everyWrapper) everyWrapper.style.display = 'none'; 

    if (val === 'Day') {
        if(everyWrapper) everyWrapper.style.display = 'flex'; 
    } 
    else if (val === 'Week') {
        if(weekUI) weekUI.style.display = 'flex';
        if(weekDayRow) weekDayRow.style.display = 'grid';
        if(weekPosSelect) weekPosSelect.value = "0"; 
    } 
    else if (val === 'Month') {
        if(monthInput) monthInput.style.display = 'block';
        if(everyWrapper) everyWrapper.style.display = 'flex'; 
    } 
    else if (val === 'Year') {
        if(yearInput) yearInput.style.display = 'block';
    }
    
    this.renderCalendar();
  },

  renderCalendar: function() {
    const calendarEl = document.getElementById('cal-days-grid');
    const monthTrigger = document.getElementById('cal-month-trigger');
    const yearTrigger = document.getElementById('cal-year-trigger');

    if (!calendarEl || !monthTrigger || !yearTrigger) return;

    const unit = document.getElementById('recur-unit').value;
    const inclSat = document.getElementById('chk-incl-sat')?.value === 'Inc';
    const inclSun = document.getElementById('chk-incl-sun')?.value === 'Inc';
    const everyNum = parseInt(document.getElementById('recur-num').value) || 1;
    const startDateVal = document.getElementById('recur-start-datetime').value;

    calendarEl.innerHTML = '';
    const year = this.currentViewDate.getFullYear();
    const month = this.currentViewDate.getMonth();
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    monthTrigger.textContent = monthNames[month];
    yearTrigger.textContent = year;

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    today.setHours(0,0,0,0);

    for (let i = 0; i < firstDay; i++) {
        const emptyDiv = document.createElement('div');
        emptyDiv.className = 'cal-day empty';
        calendarEl.appendChild(emptyDiv);
    }

    const hasFifthWeek = daysInMonth >= 29;
    this.checkFifthWeekVisibility(hasFifthWeek);

    let effectiveActiveDates = new Set();
    if (unit === 'Week' || unit === 'Year') {
        this.selectedCalendarDates.forEach(dateStr => {
            let dObj = new Date(dateStr);
            let safety = 0;
            while (safety < 30) {
                const checkStr = `${dObj.getFullYear()}-${String(dObj.getMonth()+1).padStart(2,'0')}-${String(dObj.getDate()).padStart(2,'0')}`;
                const dayOfWeek = dObj.getDay();
                let isHoliday = this.holidays.includes(checkStr);
                let isExcludedWeekend = (dayOfWeek === 6 && !inclSat) || (dayOfWeek === 0 && !inclSun);

                if (isHoliday || isExcludedWeekend) {
                    dObj.setDate(dObj.getDate() + 1);
                    safety++;
                } else {
                    effectiveActiveDates.add(checkStr);
                    break;                }
            }
        });
    }

    let activeMonthDays = new Set();
    if (unit === 'Month') {
        let isMonthActive = true;
        if (startDateVal) {
             const sD = new Date(startDateVal);
             const diff = (year - sD.getFullYear()) * 12 + (month - sD.getMonth());
             if (diff < 0 || diff % everyNum !== 0) {
                 isMonthActive = false;
             }
        }
        
        if (isMonthActive) {
            this.monthSelectedDates.forEach(dayNum => {
                let targetDate = new Date(year, month, dayNum);
                if (targetDate.getMonth() !== month) return;

                let safety = 0;
                while (safety < 30) {
                    const checkStr = `${targetDate.getFullYear()}-${String(targetDate.getMonth()+1).padStart(2,'0')}-${String(targetDate.getDate()).padStart(2,'0')}`;
                    const dayOfWeek = targetDate.getDay();
                    let isHoliday = this.holidays.includes(checkStr);
                    let isExcludedWeekend = (dayOfWeek === 6 && !inclSat) || (dayOfWeek === 0 && !inclSun);

                    if (isHoliday || isExcludedWeekend) {
                        targetDate.setDate(targetDate.getDate() + 1);
                        safety++;
                    } else {
                        if (targetDate.getMonth() === month) {
                            activeMonthDays.add(targetDate.getDate());
                        }
                        break;
                    }
                }
            });
        }
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month, d);
        dateObj.setHours(0,0,0,0);
        const dayOfWeek = dateObj.getDay(); 
        const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;

        let isActive = false;
        let isFrozen = false;
        let isExcluded = false;

        if (dateObj < today) isFrozen = true;
        if (this.holidays.includes(dateStr)) isFrozen = true;

        if (!inclSun && dayOfWeek === 0) isExcluded = true;
        if (!inclSat && dayOfWeek === 6) isExcluded = true;

        if (unit === 'Day' && startDateVal) {
            const startObj = new Date(startDateVal);
            startObj.setHours(0,0,0,0);
            const diffTime = dateObj.getTime() - startObj.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            if (diffDays >= 0 && (diffDays % everyNum === 0)) {
                 let finalDate = new Date(dateObj);
                 let safety = 0;
                 while(safety < 30) {
                     const fStr = `${finalDate.getFullYear()}-${String(finalDate.getMonth()+1).padStart(2,'0')}-${String(finalDate.getDate()).padStart(2,'0')}`;
                     const fDay = finalDate.getDay();
                     let isHol = this.holidays.includes(fStr);
                     let isExcl = (fDay === 6 && !inclSat) || (fDay === 0 && !inclSun);
                     
                     if (isHol || isExcl) {
                         finalDate.setDate(finalDate.getDate() + 1);
                         safety++;
                     } else {
                         if (fStr === dateStr) isActive = true;
                         break;
                     }
                 }
            }
        } 
        else if (unit === 'Month') {
             if (activeMonthDays.has(d)) isActive = true;
        }
        else if (unit === 'Week' || unit === 'Year') {
             if (effectiveActiveDates.has(dateStr)) isActive = true;
        }

        const dayDiv = document.createElement('div');
        dayDiv.textContent = d;
        dayDiv.className = `cal-day ${isFrozen ? 'disabled' : ''} ${isExcluded ? 'excluded' : ''} ${isActive ? 'active' : ''}`;
        
        if (!isFrozen && !isExcluded) {
            dayDiv.onclick = () => this.handleDateClick(d, unit);
        }
        calendarEl.appendChild(dayDiv);
    }
  },

  checkFifthWeekVisibility: function(hasFifth) {
      const fifthChk = document.getElementById('chk-week-fifth');
      if(fifthChk) {
          const parent = fifthChk.parentNode; 
          if(hasFifth) {
              fifthChk.disabled = false;
              if(parent) parent.style.display = 'inline-flex';
          } else {
              fifthChk.checked = false;
              fifthChk.disabled = true;
              if(parent) parent.style.display = 'none';
          }
      }
  },

  handleDateClick: function(date, unit) {
      const y = this.currentViewDate.getFullYear();
      const m = String(this.currentViewDate.getMonth() + 1).padStart(2, '0');
      const d = String(date).padStart(2, '0');
      const fullDateStr = `${y}-${m}-${d}`;

      if (this.selectedCalendarDates.has(fullDateStr)) {
          this.selectedCalendarDates.delete(fullDateStr);
      } else {
          this.selectedCalendarDates.add(fullDateStr);
      }

      if (unit === 'Week') {
        this.refreshWeekUI(); 
      }
      else if (unit === 'Month') {
          const idx = this.monthSelectedDates.indexOf(date);
          if (idx > -1) this.monthSelectedDates.splice(idx, 1);
          else if (this.monthSelectedDates.length < 5) this.monthSelectedDates.push(date);
          const display = document.getElementById('recur-month-dates-display');
          if(display) display.value = this.monthSelectedDates.sort((a,b)=>a-b).join(', ');
      }
      else if (unit === 'Year') {
           const viewMonth = this.currentViewDate.getMonth();
           const exists = this.yearSelectedDates.find(x => x.day === date && x.month === viewMonth);
           if (exists) this.yearSelectedDates = this.yearSelectedDates.filter(x => !(x.day === date && x.month === viewMonth));
           else if(this.yearSelectedDates.length < 5) this.yearSelectedDates.push({ day: date, month: viewMonth });
           const input = document.getElementById('recur-year-date-display');
           const mNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
           if(input) input.value = this.yearSelectedDates.map(x => `${mNames[x.month]} ${x.day}`).join(", ");
      }
      this.updateAnchorFromSelection(unit);
      this.renderCalendar();
  },

  changeMonth: function(offset) {
      this.currentViewDate.setMonth(this.currentViewDate.getMonth() + offset);
      const unit = document.getElementById('recur-unit');
      if (unit && unit.value === 'Week') this.syncCalendarFromWeekUI();
      this.renderCalendar();
  },
  
  toggleWeekday: function(el) {
      if(el) el.classList.toggle('active');
      this.syncCalendarFromWeekUI(); 
      this.renderCalendar();
  },
  
  toggleAllWeeks: function(source) {
      const checkboxes = document.querySelectorAll('.week-chk:not(#chk-week-all)');
      checkboxes.forEach(chk => {
          if (!chk.disabled && chk.offsetParent !== null) { 
              chk.checked = source.checked;
          }
      });
      this.syncCalendarFromWeekUI(); 
      this.renderCalendar();
  },

  handleWeekCheck: function(chk) {
      this.syncAllCheckbox();
      this.syncCalendarFromWeekUI(); 
      this.renderCalendar();
  },

  syncAllCheckbox: function() {
      const visible = [...document.querySelectorAll('.week-chk:not(#chk-week-all)')]
          .filter(c => !c.disabled && c.offsetParent !== null); 
      
      const allChecked = visible.length > 0 && visible.every(c => c.checked);
      const allChk = document.getElementById('chk-week-all');
      if(allChk) allChk.checked = allChecked;
  },

  toggleMonthPicker: function() {
      const p = document.getElementById('cal-month-picker');
      const y = document.getElementById('cal-year-picker');
      if(p) {
          p.style.display = (p.style.display === 'grid') ? 'none' : 'grid';
          if(y) y.style.display = 'none'; 
      }
  },

  toggleYearPicker: function() {
      const p = document.getElementById('cal-month-picker');
      const y = document.getElementById('cal-year-picker');
      if(y && y.innerHTML === '') {
          const currentYear = new Date().getFullYear();
          for(let i = currentYear; i < currentYear + 10; i++) {
              const div = document.createElement('div');
              div.className = 'picker-item';
              div.textContent = i;
              div.onclick = () => { this.currentViewDate.setFullYear(i); this.renderCalendar(); y.style.display = 'none'; };
              y.appendChild(div);
          }
      }
      if(y) {
          y.style.display = (y.style.display === 'grid') ? 'none' : 'grid';
          if(p) p.style.display = 'none'; 
      }
  },
  
  selectCalMonth: function(monthIndex) {
      this.currentViewDate.setMonth(monthIndex);
      this.renderCalendar();
      document.getElementById('cal-month-picker').style.display = 'none';
  },

  toggleHelpModal: function() {
      const modal = document.getElementById('help-modal');
      modal.style.display = (modal.style.display === 'flex') ? 'none' : 'flex';
  },

  toggleVoiceRecording: function() {
      const btn = document.getElementById('btn-record-mic');
      if (!this.isRecordingVoice) {
          navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
              this.mediaRecorder = new MediaRecorder(stream);
              this.mediaRecorder.start();
              this.audioChunks = [];
              this.mediaRecorder.ondataavailable = e => this.audioChunks.push(e.data);
              this.mediaRecorder.onstop = () => {
                  this.audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
                  document.getElementById('media-preview-container').style.display = 'block';
                  document.getElementById('audio-preview').src = URL.createObjectURL(this.audioBlob);
                  document.getElementById('audio-preview').style.display = 'block';
                  document.getElementById('btn-remove-audio').style.display = 'inline-block';
                  document.getElementById('audio-status').textContent = "Voice Note Recorded";
              };
              this.isRecordingVoice = true;
              btn.innerHTML = '<span class="mic-icon animate-pulse">🔴</span> Stop Recording';
              btn.classList.add('recording');
          }).catch(e => alert("Mic permission denied"));
      } else {
          this.mediaRecorder.stop();
          this.isRecordingVoice = false;
          btn.innerHTML = '🎤 Record';
          btn.classList.remove('recording');
      }
  },

  removeAudio: function() {
      this.audioBlob = null;
      this.audioChunks = [];
      document.getElementById('audio-preview').style.display = 'none';
      document.getElementById('audio-preview').src = "";
      document.getElementById('btn-remove-audio').style.display = 'none';
      document.getElementById('audio-status').textContent = "";
  },

  handleFormSubmit: async function() {
    const form = document.getElementById('delegationForm');
    if(!form.checkValidity()) { form.reportValidity(); return; }

    const formData = new FormData(form);
    const obj = Object.fromEntries(formData.entries());
    const isRecurring = document.querySelector('input[name="taskType"]:checked').value === 'Recurring';

    const leadTimeVal = isRecurring ? document.getElementById('time-duration').value : document.getElementById('lead-time-one').value;
    
    if (!/^\d{3}:[0-5]\d:[0-5]\d$/.test(leadTimeVal)) {
        alert("Strict Format Required: Lead Time must be exactly HHH:MM:SS (e.g., 000:36:00).");
        
        const targetInput = document.getElementById(isRecurring ? 'time-duration' : 'lead-time-one');
        targetInput.value = ""; 
        targetInput.classList.add('input-error');
        targetInput.focus();
        setTimeout(() => targetInput.classList.remove('input-error'), 2000);
        
        return; 
    }

    if(isRecurring) {
      obj.colStartDate = document.getElementById('recur-start-datetime').value.replace("T", " ");
      obj.colLeadTime = document.getElementById('time-duration').value;
      obj.colEvery = document.getElementById('recur-num').value;
      obj.colFreq = document.getElementById('recur-unit').value;
      obj.colNoSat = document.getElementById('chk-incl-sat')?.value === 'Inc';
      obj.colNoSun = document.getElementById('chk-incl-sun')?.value === 'Inc';
      
      if (obj.colFreq === 'Week') {
          const allChk = document.getElementById('chk-week-all');
          if (allChk && allChk.checked) {
              obj.colWeekMode = "All";
          } else {
              const selectedPos = [];
              document.querySelectorAll('.week-chk:checked').forEach(c => {
                  if(c.id !== 'chk-week-all') selectedPos.push(c.value);
              });
              obj.colWeekMode = selectedPos.join(",");
          }
          const daysMap = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
          const activeDays = [];
          document.querySelectorAll('.weekday-circle.active').forEach(el => activeDays.push(daysMap[parseInt(el.getAttribute('data-day'))]));
          obj.colSelectData = activeDays.join(",");
      } else if (obj.colFreq === 'Month') {
          obj.colSelectData = this.monthSelectedDates.sort((a,b)=>a-b).join(",");
      } else if (obj.colFreq === 'Year') {
          const mNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          obj.colSelectData = this.yearSelectedDates.map(x => `${x.day} ${mNames[x.month]}`).join(", ");
      }
    } else {
      obj.colFreq = "One Time";
      obj.colStartDate = document.getElementById('date-start-one').value.replace("T", " ");
      obj.colLeadTime = document.getElementById('lead-time-one').value;
      obj.colNoSat = true; obj.colNoSun = false;
    }

    const btn = document.getElementById('btn-save-task');
    btn.textContent = "Uploading..."; btn.disabled = true;

    // Process multiple selected files dynamically (Max 10)
    const filePromises = this.selectedTaskFiles.map(file => this.readFile(file));
    const p1 = filePromises.length > 0 ? Promise.all(filePromises) : Promise.resolve(null);
    const p2 = this.audioBlob ? this.readBlob(this.audioBlob) : Promise.resolve(null);

    Promise.all([p1, p2]).then(([fDataArray, aData]) => {
        API.run('submitTask', obj, fDataArray, aData, this.audioBlob ? 'audio/webm' : null).then(res => {
           alert(res.message); 
           this.resetForm(); 
           btn.textContent = "Assign Task"; 
           btn.disabled = false;
        }).catch(e => { 
           alert("Error: " + e); 
           btn.textContent = "Assign Task"; 
           btn.disabled = false; 
        });
    });
  },

  readFile: function(file) { return new Promise((resolve) => { const reader = new FileReader(); reader.onload = (e) => resolve({ name: file.name, mimeType: file.type, data: e.target.result.split(',')[1] }); reader.readAsDataURL(file); }); },
  readBlob: function(blob) { return new Promise((resolve) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result.split(',')[1]); reader.readAsDataURL(blob); }); }
};
</script>