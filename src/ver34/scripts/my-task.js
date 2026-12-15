<script>
window.MyTask = {
  activePendingTab: 'Ask', 
  pendingAsksData: [], pendingAsksPage: 1, pendingAsksPageSize: 5, pendingGoToTask: null,
  data: [], filteredData: [], filesStore: {}, remarksStore: {},
  currentStatusFilter: '', viewMode: 'Me', 
  searchQueryId: '', searchQueryTitle: '', searchTimer: null,
  currentFetchToken: null, // 🌟 Fix: Tab Switching Server Sync Token
  selectedTeams: new Set(), selectedEmps: new Set(), selectedTypes: new Set(), selectedFreqs: new Set(),
  uniqueTeams: [], uniqueEmps: [], uniqueTypes: [], uniqueFreqs: [],
  pageSize: 10, currentPage: 1, autoRefreshTimer: null,
  reopenTaskId: null, reopenRemarks: null,
  
  editTimeTaskId: null, editTimeStartStr: null,

  modalState: { taskId: '', commentId: '', taskTitle: '', taskDesc: '', recipients: [], mode: 'SAME', globalType: null, isUserSelected: false, fileObjs: [] },
  replyState: { taskId: '', commentId: '', parentAskId: '', threadId: '', recipients: [], mode: 'SAME', globalType: null, isUserSelected: false, fileObjs: [] },
  
  usersList: [],
  mentionState: { active: false, inputEl: null, dropdownEl: null, startPos: -1, query: '' },

  init: function () {
    document.getElementById('my-tasks-view').style.display = 'block';
    const user = State.currentUser || {};
    const filterBar = document.getElementById('task-filter-bar');
    const teamFilter = document.getElementById('filter-team-container');
    const empFilter = document.getElementById('filter-emp-container');
    const modeToggle = document.getElementById('filter-mode-toggle');

    this.viewMode = 'Me';
    this.selectedTeams.clear(); this.selectedEmps.clear(); this.selectedTypes.clear(); this.selectedFreqs.clear();
    this.currentStatusFilter = '';

    filterBar.classList.add('hidden'); teamFilter.classList.add('hidden');
    empFilter.classList.add('hidden'); modeToggle.classList.add('hidden');

    if (user.role === 'Admin') {
      this.viewMode = 'Me'; 
      filterBar.classList.remove('hidden'); teamFilter.classList.remove('hidden');
      empFilter.classList.remove('hidden'); modeToggle.classList.remove('hidden');
    } else if (user.role === 'Manager') {
      this.viewMode = 'Me';
      filterBar.classList.remove('hidden'); modeToggle.classList.remove('hidden');
      empFilter.classList.remove('hidden'); 
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else if (user.portalRole === 'MDO') {
      this.viewMode = 'Team';
      filterBar.classList.remove('hidden');
      modeToggle.classList.remove('hidden');
    } else {
      filterBar.classList.remove('hidden');
    }

    google.script.run.withSuccessHandler(u => { this.usersList = u || []; }).getAllUsers();
    this.setupMentionListeners('modal-comment-input', 'main-mention-dropdown', 'main');
    this.setupMentionListeners('modal-reply-input', 'reply-mention-dropdown', 'reply');

    const leadInput = document.getElementById('ro-lead');
    if (leadInput && !leadInput.dataset.colonBound) {
      leadInput.addEventListener("input", function(e) {
        let val = e.target.value.replace(/\D/g, "");
        if (val.length > 3 && val.length <= 5) val = val.substring(0, 3) + ":" + val.substring(3);
        else if (val.length > 5) val = val.substring(0, 3) + ":" + val.substring(3, 5) + ":" + val.substring(5, 7);
        e.target.value = val;
      });
      leadInput.addEventListener("keydown", function(e) {
        if (e.key === "Backspace" && e.target.value.endsWith(":")) e.target.value = e.target.value.slice(0, -1);
      });
      leadInput.dataset.colonBound = "true";
    }

    const etLeadInput = document.getElementById('et-lead');
    if (etLeadInput && !etLeadInput.dataset.colonBound) {
      etLeadInput.addEventListener("input", function(e) {
        let val = e.target.value.replace(/\D/g, "");
        if (val.length > 3 && val.length <= 5) val = val.substring(0, 3) + ":" + val.substring(3);
        else if (val.length > 5) val = val.substring(0, 3) + ":" + val.substring(3, 5) + ":" + val.substring(5, 7);
        e.target.value = val;
      });
      etLeadInput.addEventListener("keydown", function(e) {
        if (e.key === "Backspace" && e.target.value.endsWith(":")) e.target.value = e.target.value.slice(0, -1);
      });
      etLeadInput.dataset.colonBound = "true";
    }

    this.loadData();
    if (this.autoRefreshTimer) clearInterval(this.autoRefreshTimer);

    document.addEventListener('click', (e) => {
      this.closeAllDropdowns();
      if (!e.target.closest('.mention-dropdown') && !e.target.closest('.task-input')) {
        if(this.mentionState.dropdownEl) this.mentionState.dropdownEl.classList.add('hidden');
      }
    });
  },

  setSearchFilter: function() {
    const idEl = document.getElementById('task-search-input');
    const titleEl = document.getElementById('task-title-search-input');
    const newSearchId = idEl ? idEl.value.toLowerCase().trim() : '';
    this.searchQueryTitle = titleEl ? titleEl.value.toLowerCase().trim() : '';
    this.currentPage = 1;

    let needsServerFetch = false;

    // 🌟 FIX: Always trigger a server fetch when Task ID changes to search the entire database globally.
    if (newSearchId !== this.searchQueryId) {
        needsServerFetch = true;
        this.searchQueryId = newSearchId;
    }

    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (needsServerFetch) {
          this.loadData(); // 🚀 Global Server Search
      } else {
          this.applyFilters(); // Fast local filter for titles
      }
    }, 400);
  },

  goToTask: function(taskId) {
      const taskIndex = this.data.findIndex(t => String(t.id) === String(taskId));
      
      if (taskIndex === -1) {
          // 🌟 FIX: If task isn't loaded yet, force a global server search first.
          if (this.searchQueryId !== String(taskId).toLowerCase()) {
              this.pendingGoToTask = taskId; 
              this.searchQueryId = String(taskId).toLowerCase(); 
              this.loadData(); // Fetch from server checking ALL rows
              return; 
          } else {
              // We have now checked the server till the last row. If still not found, throw error.
              alert("Task #" + taskId + " is no longer accessible (It might be validated or closed).");
              return;
          }
      }

      this.selectedTeams.clear(); this.selectedEmps.clear(); this.selectedTypes.clear(); this.selectedFreqs.clear();
      this.currentStatusFilter = '';
      
      this.renderTeamDropdown(); this.renderEmpDropdown(); this.renderTypeDropdown(); this.renderFreqDropdown();
      if(document.getElementById('task-filter-bar') && !document.getElementById('task-filter-bar').classList.contains('hidden')){
          this.updateTabUI(this.viewMode);
      }

      this.filteredData = [...this.data];
      document.getElementById('active-filter-desc').textContent = `Showing ${this.filteredData.length} tasks (${this.viewMode === 'Me' ? 'My' : 'Team'} View)`; 
      
      const filteredIndex = this.filteredData.findIndex(t => String(t.id) === String(taskId));
      
      if (filteredIndex !== -1) {
          this.currentPage = Math.floor(filteredIndex / this.pageSize) + 1;
          this.renderAll(); 
          
          setTimeout(() => {
              const card = document.getElementById('task-card-' + taskId);
              if (card) {
                  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  card.classList.add('ring-4', 'ring-yellow-400', 'transition-all', 'duration-500');
                  setTimeout(() => card.classList.remove('ring-4', 'ring-yellow-400'), 3000);
              }
          }, 400);
      }
  },

  loadPendingAsks: function() {
      if (!State.currentUser) return;
      google.script.run.withSuccessHandler((asks) => {
          this.pendingAsksData = asks || [];
          this.pendingAsksPage = 1; 
          this.renderPendingAsks();
      }).getPendingAsks(State.currentUser, this.viewMode);
  },

  switchPendingTab: function(tabName) {
      this.activePendingTab = tabName;
      this.pendingAsksPage = 1; 
      this.renderPendingAsks();
  },

  renderPendingAsks: function() {
      const container = document.getElementById('pending-asks-container');
      if (!container) return;
      const allMentions = this.pendingAsksData || [];
      
      if (allMentions.length === 0) {
          container.classList.add('hidden');
          container.innerHTML = '';
          return;
      }

      const askList = allMentions.filter(a => a.type === 'Ask');
      const msgList = allMentions.filter(a => a.type === 'Message' || a.type === 'Reply');
      
      const activeList = this.activePendingTab === 'Ask' ? askList : msgList;
      
      const totalPages = Math.max(1, Math.ceil(activeList.length / this.pendingAsksPageSize));
      if (this.pendingAsksPage > totalPages) this.pendingAsksPage = totalPages;
      const startIdx = (this.pendingAsksPage - 1) * this.pendingAsksPageSize;
      const currentAsks = activeList.slice(startIdx, startIdx + this.pendingAsksPageSize);
      
      let html = `
      <div class="bg-slate-50 border border-slate-300 rounded-2xl p-4 shadow-sm flex flex-col h-[525px]">
          <div id="pending-asks-header" class="cursor-grab hover:bg-slate-200 p-2 -mt-2 -mx-2 rounded-t-lg flex items-center gap-2 select-none transition-colors">
              <span class="text-xl animate-bounce pointer-events-none">🔔</span>
              <span class="font-extrabold text-slate-800 pointer-events-none text-base">Pending Mentions</span>
          </div>

          <div class="flex gap-2 border-b border-slate-200 pb-3 mt-2 shrink-0">
              <button onclick="window.MyTask.switchPendingTab('Ask')" class="flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${this.activePendingTab === 'Ask' ? 'bg-red-100 text-red-700 border border-red-300 shadow-sm' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-100'}">
                  ❓ Ask (${askList.length})
              </button>
              <button onclick="window.MyTask.switchPendingTab('Message')" class="flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${this.activePendingTab === 'Message' ? 'bg-blue-100 text-blue-700 border border-blue-300 shadow-sm' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-100'}">
                  ✉️ Message (${msgList.length})
              </button>
          </div>

          <div class="overflow-y-auto flex-1 pr-1 mt-3 scrollbar-thin">
              <div class="flex flex-col gap-3 pb-2">
      `;
      
      if (currentAsks.length === 0) {
          html += `<div class="p-6 text-center text-slate-400 font-medium text-sm italic border border-dashed border-slate-200 rounded-lg">No pending ${this.activePendingTab.toLowerCase()}s here.</div>`;
      } else {
          currentAsks.forEach(ask => {
              const safeReceiver = ask.receiver ? ask.receiver.split('@')[0] : 'Unknown';
              const safeSender = ask.sender ? ask.sender.split('@')[0] : 'Unknown';
              
              let timeStr = "Just now";
              if (ask.timestamp) {
                  const d = new Date(ask.timestamp);
                  timeStr = `${d.getDate().toString().padStart(2,'0')}-${(d.getMonth()+1).toString().padStart(2,'0')}-${d.getFullYear()} ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
              }

              let typeBadge = '';
              if (ask.type === 'Ask') {
                  typeBadge = `<span class="text-[9px] font-bold bg-red-100 text-red-700 border border-red-200 px-1.5 py-0.5 rounded shadow-sm">❓ ASK</span>`;
              } else if (ask.type === 'Reply') {
                  typeBadge = `<span class="text-[9px] font-bold bg-blue-100 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded shadow-sm">💬 REPLY</span>`;
              } else {
                  typeBadge = `<span class="text-[9px] font-bold bg-orange-100 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded shadow-sm">✉️ MSG</span>`;
              }

              html += `
                  <div class="bg-white border border-slate-200 rounded-xl p-3 shadow-sm hover:border-slate-300 hover:shadow-md transition-all group relative">
                      <div class="flex justify-between items-start mb-1.5 gap-2">
                          <div class="font-bold text-slate-800 text-sm leading-tight truncate w-full" title="${ask.taskTitle}">${ask.taskTitle}</div>
                          <div class="flex items-center gap-1 shrink-0">
                              ${typeBadge}
                              <span class="text-[10px] font-mono font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded border border-slate-200">#${ask.taskId}</span>
                          </div>
                      </div>
                      
                      <div class="text-[11px] text-slate-500 flex items-center gap-1.5 mb-2 font-medium bg-slate-50 py-1 px-2 rounded-md border border-slate-100">
                          <span class="truncate max-w-[80px] text-slate-700 font-bold" title="${safeSender}">${safeSender}</span> 
                          <i class="fas fa-long-arrow-alt-right text-slate-400"></i> 
                          <span class="truncate max-w-[80px] text-indigo-600 font-bold" title="@${safeReceiver}">@${safeReceiver}</span>
                          <span class="ml-auto text-[9px] text-slate-400 font-mono"><i class="far fa-clock"></i> ${timeStr}</span>
                      </div>

                      <div class="text-xs text-slate-700 italic mb-3 line-clamp-2 pl-2 border-l-2 ${ask.type === 'Ask' ? 'border-red-300' : (ask.type === 'Reply' ? 'border-blue-300' : 'border-orange-300')}">
                          "${ask.text}"
                      </div>
                      
                     <button onclick="window.MyTask.handlePendingClick('${String(ask.taskId || '').replace(/'/g, "\\'")}', ${ask.rowIdx}, '${String(ask.type || '').replace(/'/g, "\\'")}', '${String(ask.askId || '').replace(/'/g, "\\'")}')" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 font-bold py-2 rounded-lg text-xs transition-colors duration-200 border border-slate-200">
                     Go To Task ➔
                    </button>
                  </div>
              `;
          });
      }
      
      html += `</div></div>`; 
      
      if (totalPages > 1) {
          html += `
          <div class="pt-3 mt-1 border-t border-slate-200 flex justify-between items-center shrink-0">
              <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Page ${this.pendingAsksPage} of ${totalPages}</span>
              <div class="flex gap-1.5">
                  <button onclick="window.MyTask.changePendingAsksPage(${this.pendingAsksPage - 1})" class="px-3 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm" ${this.pendingAsksPage === 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>
                  <button onclick="window.MyTask.changePendingAsksPage(${this.pendingAsksPage + 1})" class="px-3 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm" ${this.pendingAsksPage === totalPages ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>
              </div>
          </div>`;
      }
      
      html += `</div>`; 
      container.innerHTML = html;
      container.classList.remove('hidden');
      
      this.makeDraggable();
  },

  changePendingAsksPage: function(newPage) {
      this.pendingAsksPage = newPage;
      this.renderPendingAsks();
  },

  handlePendingClick: function(taskId, rowIdx, type, askId) {
      if (type === 'Message' || type === 'Reply') {
          if (type === 'Message') {
              this.pendingAsksData = this.pendingAsksData.filter(a => a.rowIdx !== rowIdx);
          } else if (type === 'Reply') {
              if (askId) this.pendingAsksData = this.pendingAsksData.filter(a => a.askId !== askId);
              else this.pendingAsksData = this.pendingAsksData.filter(a => a.rowIdx !== rowIdx);
          }
          this.renderPendingAsks();
          google.script.run.markCommentAsRead(rowIdx);
      }
      this.goToTask(taskId);
  },

  makeDraggable: function() {
    const box = document.getElementById("pending-asks-container");
    const header = document.getElementById("pending-asks-header");
    if (!box || !header) return;

    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;

    header.onmousedown = function(e) {
      e = e || window.event;
      e.preventDefault();
      pos3 = e.clientX;
      pos4 = e.clientY;
      document.onmouseup = closeDragElement;
      document.onmousemove = elementDrag;
      header.classList.remove("cursor-grab");
      header.classList.add("cursor-grabbing");
    };
    
    // --- Touch Support for Tab/Mobile ---
    header.ontouchstart = function(e) {
      e = e || window.event;
      const touch = e.touches[0];
      pos3 = touch.clientX;
      pos4 = touch.clientY;
      document.ontouchend = closeDragElement;
      document.ontouchmove = elementDragTouch;
      header.classList.remove("cursor-grab");
      header.classList.add("cursor-grabbing");
    };

    function elementDrag(e) {
      e = e || window.event;
      e.preventDefault();
      pos1 = pos3 - e.clientX;
      pos2 = pos4 - e.clientY;
      pos3 = e.clientX;
      pos4 = e.clientY;
      if (box.style.right !== 'auto') box.style.right = 'auto';
      box.style.top = (box.offsetTop - pos2) + "px";
      box.style.left = (box.offsetLeft - pos1) + "px";
    }
    
    function elementDragTouch(e) {
      e = e || window.event;
      e.preventDefault(); // Prevents scrolling while dragging
      const touch = e.touches[0];
      pos1 = pos3 - touch.clientX;
      pos2 = pos4 - touch.clientY;
      pos3 = touch.clientX;
      pos4 = touch.clientY;
      if (box.style.right !== 'auto') box.style.right = 'auto';
      box.style.top = (box.offsetTop - pos2) + "px";
      box.style.left = (box.offsetLeft - pos1) + "px";
    }

    function closeDragElement() {
      document.onmouseup = null;
      document.onmousemove = null;
      document.ontouchend = null;
      document.ontouchmove = null;
      header.classList.remove("cursor-grabbing");
      header.classList.add("cursor-grab");
    }
  },

  toggleTeamDropdown: function (e) { e.stopPropagation(); this.closeAllDropdowns('team'); document.getElementById('dd-team-list').classList.toggle('hidden'); },
  toggleEmpDropdown: function (e) { e.stopPropagation(); this.closeAllDropdowns('emp'); document.getElementById('dd-emp-list').classList.toggle('hidden'); },
  toggleTypeDropdown: function (e) { e.stopPropagation(); this.closeAllDropdowns('type'); document.getElementById('dd-type-list').classList.toggle('hidden'); },
  toggleFreqDropdown: function (e) { e.stopPropagation(); this.closeAllDropdowns('freq'); document.getElementById('dd-freq-list').classList.toggle('hidden'); }, 
  
  closeAllDropdowns: function(except) {
      if(except !== 'team') document.getElementById('dd-team-list').classList.add('hidden');
      if(except !== 'emp') document.getElementById('dd-emp-list').classList.add('hidden');
      if(except !== 'type') document.getElementById('dd-type-list').classList.add('hidden');
      if(except !== 'freq') { const f = document.getElementById('dd-freq-list'); if(f) f.classList.add('hidden'); } 
  },

  processFilterOptions: function () {
      this.updateDropdownOptions(); // Initial load pe saare dropdowns set karega
  },

  renderTeamDropdown: function() { 
      const container = document.getElementById('dd-team-list'); if(!container) return; 
      let html = ''; 
      (this.dynamicTeams || []).forEach(tm => { html += `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50"><input type="checkbox" value="${tm}" onchange="window.MyTask.toggleTeamFilter(this)" ${this.selectedTeams.has(tm) ? 'checked' : ''} class="chk-custom"><span class="text-sm text-slate-700">${tm}</span></label>`; }); 
      container.innerHTML = html || '<div class="p-2 text-sm text-slate-400">No teams</div>'; 
  },
  renderEmpDropdown: function() { 
      const container = document.getElementById('dd-emp-list'); if(!container) return; 
      let list = this.dynamicEmps || []; 
      if (this.viewMode === 'Me' || (this.viewMode === 'Team' && State.currentUser.role === 'Manager')) list = list.filter(e => e.toLowerCase() !== State.currentUser.name.toLowerCase()); 
      let html = ''; 
      list.forEach(emp => { html += `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50"><input type="checkbox" value="${emp}" onchange="window.MyTask.toggleEmpFilter(this)" ${this.selectedEmps.has(emp) ? 'checked' : ''} class="chk-custom"><span class="text-sm text-slate-700">${emp}</span></label>`; }); 
      container.innerHTML = html || '<div class="p-2 text-sm text-slate-400">No employees</div>'; 
  },
  renderTypeDropdown: function() {
      const container = document.getElementById('dd-type-list'); if(!container) return;
      let html = '';
      (this.dynamicTypes || []).forEach(ty => { html += `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50"><input type="checkbox" value="${ty}" onchange="window.MyTask.toggleTypeFilter(this)" ${this.selectedTypes.has(ty) ? 'checked' : ''} class="chk-custom"><span class="text-sm text-slate-700">${ty}</span></label>`; });
      container.innerHTML = html || '<div class="p-2 text-sm text-slate-400">No types</div>';
  },
  renderFreqDropdown: function() {
      const container = document.getElementById('dd-freq-list'); if(!container) return;
      let html = '';
      (this.dynamicFreqs || []).forEach(fq => { html += `<label class="flex items-center gap-3 p-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50"><input type="checkbox" value="${fq}" onchange="window.MyTask.toggleFreqFilter(this)" ${this.selectedFreqs.has(fq) ? 'checked' : ''} class="chk-custom"><span class="text-sm text-slate-700">${fq}</span></label>`; });
      container.innerHTML = html || '<div class="p-2 text-sm text-slate-400">No frequencies</div>';
  },

  // --- NAYE CROSS-FILTER FUNCTIONS ---
  getFilteredDataset: function(excludeCategory) {
      let res = [...this.data];
      const currUser = (State.currentUser.name || "").trim().toLowerCase();
      const isAdmin = State.currentUser.role === 'Admin';
      let viewMode = this.viewMode;

      // Status Filter apply karein (agar hum status ke alawa kisi aur dropdown ko calculate kar rahe hain)
      if (excludeCategory !== 'status' && this.currentStatusFilter) {
           res = res.filter(t => {
               let s = (t.status || 'Planned').trim();
               let vStat = (t.validationStatus || '').trim();
               if (vStat === 'Complete' || vStat === 'Completed') s = 'Complete';
               else if (s === 'Done' || vStat === 'To be Validated') {
                   const isValidator = (t.validator || "").trim().toLowerCase() === currUser;
                   const isAdminOverride = (isAdmin && (viewMode === 'Team' || viewMode === 'My Team'));
                   if (isValidator || isAdminOverride) s = 'To be Validated';
                   else s = 'Done';
               }
               if (s === 'Completed') s = 'Complete';
               return s === this.currentStatusFilter;
           });
      }

      // Baaki filters apply karein, par us filter ko chhod dein jiska dropdown calculate ho raha hai
      if (excludeCategory !== 'team' && this.selectedTeams.size > 0) res = res.filter(t => this.selectedTeams.has(t.team));
      if (excludeCategory !== 'emp' && this.selectedEmps.size > 0) res = res.filter(t => this.selectedEmps.has(t.doer));
      if (excludeCategory !== 'type' && this.selectedTypes.size > 0) res = res.filter(t => this.selectedTypes.has(t.taskType));
      if (excludeCategory !== 'freq' && this.selectedFreqs.size > 0) res = res.filter(t => this.selectedFreqs.has(t.frequency || t.freq || t.colFreq));

      return res;
  },

  updateDropdownOptions: function() {
      // Har dropdown ke liye valid options nikalein based on existing cross-filters
      const availTeams = new Set();
      this.getFilteredDataset('team').forEach(t => { if(t.team) availTeams.add(t.team); });

      const availEmps = new Set();
      this.getFilteredDataset('emp').forEach(t => { if(t.doer) availEmps.add(t.doer); });

      const availTypes = new Set();
      this.getFilteredDataset('type').forEach(t => { if(t.taskType) availTypes.add(t.taskType); });

      const availFreqs = new Set();
      this.getFilteredDataset('freq').forEach(t => {
          const f = t.frequency || t.freq || t.colFreq;
          if(f) availFreqs.add(f);
      });

      this.dynamicTeams = Array.from(availTeams).sort();
      this.dynamicEmps = Array.from(availEmps).sort();
      this.dynamicTypes = Array.from(availTypes).sort();
      this.dynamicFreqs = Array.from(availFreqs).sort();

      // Jo options already selected hain, unhe list mein zaroor rakhein taaki user unhe un-check kar sake
      this.selectedTeams.forEach(t => { if(!this.dynamicTeams.includes(t)) this.dynamicTeams.push(t); });
      this.selectedEmps.forEach(e => { if(!this.dynamicEmps.includes(e)) this.dynamicEmps.push(e); });
      this.selectedTypes.forEach(t => { if(!this.dynamicTypes.includes(t)) this.dynamicTypes.push(t); });
      this.selectedFreqs.forEach(f => { if(!this.dynamicFreqs.includes(f)) this.dynamicFreqs.push(f); });

      this.dynamicTeams.sort(); this.dynamicEmps.sort(); this.dynamicTypes.sort(); this.dynamicFreqs.sort();

      // Nayi dynamic lists ke saath UI update karein
      this.renderTeamDropdown();
      this.renderEmpDropdown();
      this.renderTypeDropdown();
      this.renderFreqDropdown();
  },


  toggleTeamFilter: function(chk) { if(chk.checked) this.selectedTeams.add(chk.value); else this.selectedTeams.delete(chk.value); if (State.currentUser.role === 'Admin') this.renderEmpDropdown(); this.currentPage = 1; this.applyFilters(); },
  toggleEmpFilter: function(chk) { if(chk.checked) this.selectedEmps.add(chk.value); else this.selectedEmps.delete(chk.value); this.currentPage = 1; this.applyFilters(); },
  toggleTypeFilter: function(chk) { if(chk.checked) this.selectedTypes.add(chk.value); else this.selectedTypes.delete(chk.value); this.currentPage = 1; this.applyFilters(); },
  toggleFreqFilter: function(chk) { if(chk.checked) this.selectedFreqs.add(chk.value); else this.selectedFreqs.delete(chk.value); this.currentPage = 1; this.applyFilters(); },

  setStatusFilter: function(statusKey) { 
      // Agar same tab pe click kiya hai toh filter hata do (toggle off), warna naya filter lagao
      if (this.currentStatusFilter === statusKey) {
          this.currentStatusFilter = '';
      } else {
          this.currentStatusFilter = statusKey; 
      }
      this.currentPage = 1; 
      this.applyFilters(); 
  },
  
  resetFilters: function () { 
    const prevMode = this.viewMode; 
    this.selectedTeams.clear(); this.selectedEmps.clear(); this.selectedTypes.clear(); this.selectedFreqs.clear(); 
    this.currentStatusFilter = ''; this.currentPage = 1; this.viewMode = prevMode; 
    
    this.searchQueryId = '';
    this.searchQueryTitle = '';
    const searchInputId = document.getElementById('task-search-input');
    if (searchInputId) searchInputId.value = '';
    const searchInputTitle = document.getElementById('task-title-search-input');
    if (searchInputTitle) searchInputTitle.value = '';

    if (State.currentUser.role === 'Manager' || State.currentUser.role === 'Admin') { 
        this.updateTabUI(prevMode);
        
        const empFilter = document.getElementById('filter-emp-container');
        if (empFilter) {
            empFilter.classList.remove('hidden'); 
        }

        const teamFilter = document.getElementById('filter-team-container');
        if (teamFilter && State.currentUser.role === 'Admin') {
            teamFilter.classList.remove('hidden');
        }
    } 
    
    this.renderTeamDropdown(); 
    this.renderEmpDropdown(); 
    this.renderTypeDropdown(); 
    this.renderFreqDropdown(); 
    this.applyFilters(); 
  },

  setMode: function (mode) { 
    this.viewMode = mode; 
    this.currentPage = 1; 
    this.data = []; 
    this.filteredData = [];
    this.filesStore = {}; 
    this.remarksStore = {}; 
    
    this.updateTabUI(mode);
    
    const container = document.getElementById('my-task-list');
    if(container) container.innerHTML = `<div class="p-16 text-center text-blue-500 font-medium text-lg animate-pulse"><i class="fas fa-circle-notch fa-spin mr-2"></i>Loading ${mode} tasks...</div>`;
    
    const boards = document.getElementById('status-boards-area');
    if(boards) boards.innerHTML = '';
    
    const activeDesc = document.getElementById('active-filter-desc');
    if(activeDesc) activeDesc.textContent = 'Loading...';

    this.selectedTeams.clear(); this.selectedEmps.clear(); this.selectedTypes.clear(); this.selectedFreqs.clear();
    this.currentStatusFilter = '';
    this.searchQueryId = '';
    this.searchQueryTitle = '';
    if(document.getElementById('task-search-input')) document.getElementById('task-search-input').value = '';
    if(document.getElementById('task-title-search-input')) document.getElementById('task-title-search-input').value = '';

    if (State.currentUser.role === 'Manager' || State.currentUser.role === 'Admin') {
        const empFilter = document.getElementById('filter-emp-container');
        if (empFilter) empFilter.classList.remove('hidden');

        const teamFilter = document.getElementById('filter-team-container');
        if (teamFilter && State.currentUser.role === 'Admin') {
            teamFilter.classList.remove('hidden');
        }
    }
    
    this.renderTeamDropdown(); this.renderEmpDropdown(); this.renderTypeDropdown(); this.renderFreqDropdown();
    this.loadData();
  },

  loadData: function () {
    if (!State.currentUser || !State.currentUser.name) return;
    const container = document.getElementById('my-task-list');
    if (this.data.length === 0 && container) container.innerHTML = `<div class="p-16 text-center text-slate-400 font-medium text-lg animate-pulse">Fetching your tasks...</div>`;
    
    const modeToSend = (this.viewMode || "Me").toLowerCase();
    
    // 🌟 FIX: Generate a token to track the request
    const fetchToken = Date.now();
    this.currentFetchToken = fetchToken;
    
    google.script.run.withSuccessHandler((res) => {
      // 🌟 FIX: If the user clicked another tab while this was loading, discard this old data
      if (this.currentFetchToken !== fetchToken) return;

      if (!res || !res.success) {
        this.handleError(res ? res.message : "Server Error");
        return;
      }
      this.data = (res.tasks || []).filter(t => {
        const stat = (t.status || "").trim();
        const vStat = (t.validationStatus || "").trim();
        return stat !== "Re-Open" && stat !== "Re-Opened" && stat.toLowerCase() !== "invalid" && vStat !== "Re-Open" && vStat !== "Re-Opened" && vStat.toLowerCase() !== "invalid";
      });
      
      this.processFilterOptions();
      this.applyFilters(); 
      this.loadPendingAsks();
      
      if (this.pendingGoToTask) {
        const tid = this.pendingGoToTask;
        this.pendingGoToTask = null;
        setTimeout(() => this.goToTask(tid), 600);
      }
    }).getMyTasks({ 
      name: State.currentUser.name, 
      role: State.currentUser.role, 
      viewMode: modeToSend,
      searchId: this.searchQueryId 
    });
  },

  updateTabUI: function(mode) {
      const btnMe = document.getElementById('btn-mode-me'); const btnTeam = document.getElementById('btn-mode-team');
      if(!btnMe || !btnTeam) return;
      const activeClass = "bg-white text-blue-600 shadow-sm ring-1 ring-black/5 font-bold";
      const inactiveClass = "text-slate-500 hover:text-slate-700 font-medium bg-transparent shadow-none ring-0";
      if (mode === 'Me') { 
        btnMe.className = `flex items-center gap-2 px-6 py-2 rounded-full text-sm transition-all duration-200 ${activeClass}`; 
        btnTeam.className = `flex items-center gap-2 px-6 py-2 rounded-full text-sm transition-all duration-200 ${inactiveClass}`; 
      } else { 
        btnTeam.className = `flex items-center gap-2 px-6 py-2 rounded-full text-sm transition-all duration-200 ${activeClass}`; 
        btnMe.className = `flex items-center gap-2 px-6 py-2 rounded-full text-sm transition-all duration-200 ${inactiveClass}`; 
      }
  },
  
  _parseDateTime: function(dtStr) {
      if(!dtStr || dtStr === '-') return new Date(0);
      let parts = dtStr.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
      if (parts) return new Date(parseInt(parts[1]), parseInt(parts[2])-1, parseInt(parts[3]), parseInt(parts[4]||0), parseInt(parts[5]||0));
      parts = dtStr.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
      if (parts) return new Date(parseInt(parts[3]), parseInt(parts[2])-1, parseInt(parts[1]), parseInt(parts[4]||0), parseInt(parts[5]||0));
      return new Date(dtStr);
  },

  applyFilters: function () {
    let res = [...this.data];
    const currUser = (State.currentUser.name || "").trim().toLowerCase();
    const isAdmin = State.currentUser.role === 'Admin';
    let viewMode = this.viewMode;

    if (this.searchQueryId) {
        res = res.filter(t => {
            const idStr = String(t.id).toLowerCase();
            return idStr === this.searchQueryId || idStr.startsWith(this.searchQueryId + '-');
        });
    }
    
    if (this.searchQueryTitle) {
        res = res.filter(t => String(t.title).toLowerCase().includes(this.searchQueryTitle));
    }

    let exactTask = null;
    if (this.searchQueryId && res.length > 0) {
        exactTask = res.find(t => String(t.id).toLowerCase() === this.searchQueryId);
        if (!exactTask && res.length === 1) exactTask = res[0];

        if (exactTask) {
            let s = (exactTask.status || 'Planned').trim();
            let vStat = (exactTask.validationStatus || '').trim();
            
            if (vStat === 'Complete' || vStat === 'Completed') s = 'Complete';
            else if (s === 'Done' || vStat === 'To be Validated') {
                const isValidator = (exactTask.validator || "").trim().toLowerCase() === currUser;
                const isAdminOverride = (isAdmin && (viewMode === 'Team' || viewMode === 'My Team'));
                if (isValidator || isAdminOverride) s = 'To be Validated';
                else s = 'Done';
            }
            if (s === 'Completed') s = 'Complete';
            
            this.currentStatusFilter = s; 
            
            const isDoer = (exactTask.doer || "").trim().toLowerCase() === currUser;
            const isValidatorRole = (exactTask.validator || "").trim().toLowerCase() === currUser;
            
            if (viewMode === 'Me' && !isDoer && !isValidatorRole) {
                this.viewMode = 'Team';
                viewMode = 'Team';
                this.updateTabUI('Team');
            } else if ((viewMode === 'Team' || viewMode === 'My Team') && (isDoer || isValidatorRole)) {
                this.viewMode = 'Me';
                viewMode = 'Me';
                this.updateTabUI('Me');
            }
        }
    }

    if (this.selectedTeams.size > 0) res = res.filter(t => this.selectedTeams.has(t.team));
    if (this.selectedEmps.size > 0) res = res.filter(t => this.selectedEmps.has(t.doer));
    if (this.selectedTypes.size > 0) res = res.filter(t => this.selectedTypes.has(t.taskType));
    if (this.selectedFreqs.size > 0) res = res.filter(t => this.selectedFreqs.has(t.frequency || t.freq || t.colFreq));

    if (this.currentStatusFilter) {
        res = res.filter(t => {
            let s = (t.status || 'Planned').trim();
            let vStat = (t.validationStatus || '').trim();
            
            if (vStat === 'Complete' || vStat === 'Completed') s = 'Complete';
            else if (s === 'Done' || vStat === 'To be Validated') {
                const isValidator = (t.validator || "").trim().toLowerCase() === currUser;
                const isAdminOverride = (isAdmin && (viewMode === 'Team' || viewMode === 'My Team'));
                if (isValidator || isAdminOverride) s = 'To be Validated';
                else s = 'Done';
            }
            
            if (s === 'Completed') s = 'Complete';
            return s === this.currentStatusFilter;
        });

        if (this.currentStatusFilter === 'To be Validated') {
            res.sort((a, b) => {
                let dateA = a.doerDoneTimestamp ? this._parseDateTime(a.doerDoneTimestamp).getTime() : 0;
                let dateB = b.doerDoneTimestamp ? this._parseDateTime(b.doerDoneTimestamp).getTime() : 0;
                return dateB - dateA;
            });
        }
        else if (['Scope of Work', 'Planned', 'Pending'].includes(this.currentStatusFilter)) {
            res.sort((a, b) => {
                let dateA = a.expectedEnd ? this._parseDateTime(a.expectedEnd).getTime() : Infinity;
                let dateB = b.expectedEnd ? this._parseDateTime(b.expectedEnd).getTime() : Infinity;
                return dateA - dateB;
            });
        }
    }

    this.filteredData = res;
    const maxPage = Math.max(1, Math.ceil(this.filteredData.length / this.pageSize));
    if (this.currentPage > maxPage) this.currentPage = 1;
    
    // YEH LINE ADD KAREIN - Ye har filter change pe dropdowns ko dynamically cross-filter karegi
    this.updateDropdownOptions(); 
    
    this.renderAll();
    document.getElementById('active-filter-desc').textContent = `Showing ${this.filteredData.length} tasks (${this.viewMode === 'Me' ? 'My' : 'Team'} View)`;

    if (exactTask) {
        setTimeout(() => {
            const card = document.getElementById('task-card-' + exactTask.id);
            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                card.classList.add('ring-4', 'ring-yellow-400', 'transition-all', 'duration-500');
                setTimeout(() => card.classList.remove('ring-4', 'ring-yellow-400'), 3000);
            }
        }, 300);
    }
  },
  
  renderAll: function() { this.renderBoards(); this.renderTable(); this.renderPagination(); },

  renderBoards: function() { 
    const container = document.getElementById('status-boards-area'); if(!container) return; 
    const currUser = (State.currentUser.name || "").trim().toLowerCase();
    const isAdmin = State.currentUser.role === 'Admin';
    const viewMode = this.viewMode;
    
    let baseData = [...this.data];

    // ==== Search Apply in Status Boards to sync counts dynamically ====
    if (this.searchQueryId) {
        baseData = baseData.filter(t => {
            const idStr = String(t.id).toLowerCase();
            return idStr === this.searchQueryId || idStr.startsWith(this.searchQueryId + '-');
        });
    }
    
    if (this.searchQueryTitle) {
        baseData = baseData.filter(t => String(t.title).toLowerCase().includes(this.searchQueryTitle));
    }
    // =================================================================

    if (this.selectedTeams.size > 0) baseData = baseData.filter(t => this.selectedTeams.has(t.team)); 
    if (this.selectedEmps.size > 0) baseData = baseData.filter(t => this.selectedEmps.has(t.doer)); 
    if (this.selectedTypes.size > 0) baseData = baseData.filter(t => this.selectedTypes.has(t.taskType)); 
    if (this.selectedFreqs.size > 0) baseData = baseData.filter(t => this.selectedFreqs.has(t.frequency || t.freq || t.colFreq)); 
    
    const counts = { 'Scope of Work':0, 'Planned':0, 'Pending':0, 'To be Validated':0, 'Done':0, 'Complete':0 }; 

    baseData.forEach(t => { 
        let s = (t.status || "Planned").trim(); 
        let vStat = (t.validationStatus || "").trim();
        
        if (vStat === 'Complete' || vStat === 'Completed') {
            s = 'Complete';
        } else if (s === 'Scope of Work') {
            s = 'Scope of Work'; 
        } else if (s === 'Done' || vStat === 'To be Validated') {
            const isValidator = (t.validator || "").trim().toLowerCase() === currUser;
            const isAdminOverride = (isAdmin && (viewMode === 'Team' || viewMode === 'My Team'));
            if (isValidator || isAdminOverride) s = 'To be Validated'; 
            else s = 'Done';
        }
        
        if (s === 'Completed') s = 'Complete';
        if (counts.hasOwnProperty(s)) counts[s]++; 
    });

    const cards = [
        { key: 'Scope of Work', color: 'slate' }, { key: 'Planned', color: 'blue' }, { key: 'Pending', color: 'red' },
        { key: 'To be Validated', label: 'Validate', color: 'orange' }, { key: 'Done', color: 'green' }, { key: 'Complete', color: 'emerald' }
    ];

    let html = ''; 
    cards.forEach(c => { 
      const count = counts[c.key] || 0; 
      if (count === 0) return; 
      const isActive = (this.currentStatusFilter === c.key) ? 'active' : ''; 
      const colorMap = { 'slate':'#64748b', 'blue':'#3b82f6', 'red':'#ef4444', 'green':'#22c55e', 'emerald':'#10b981', 'orange':'#ea580c' }; 
      html += `
      <div onclick="window.MyTask.setStatusFilter('${c.key}')" 
           class="status-3d ${isActive} cursor-pointer rounded-xl p-6 flex items-center gap-4" 
           style="border-left: 5px solid ${colorMap[c.color] || '#64748b'};">
            <div><div class="count-text text-3xl font-bold text-slate-800">${count}</div><div class="text-xs font-bold text-slate-500 uppercase tracking-wider mt-1">${c.label || c.key}</div></div>
      </div>`; 
    }); 
    container.innerHTML = html; 
  },

renderTable: function() {
    const container = document.getElementById('my-task-list'); 
    if(!container) return;
    const start = (this.currentPage - 1) * this.pageSize;
    const dataToShow = this.filteredData.slice(start, start + this.pageSize);
    
    if (this.filteredData.length === 0) { 
        container.innerHTML = `<div class="p-16 text-center flex flex-col items-center justify-center text-slate-400 bg-white rounded-xl shadow-sm border border-slate-200"><span class="font-medium text-lg">No tasks found.</span></div>`;
        return; 
    }

    const formatDT = (dStr) => {
        if (!dStr || dStr === '-') return '-';
        const str = String(dStr).trim();
        let parts = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
        if (parts) { return `${parts[3].padStart(2, '0')}-${parts[2].padStart(2, '0')}-${parts[1]} ${(parts[4] || '0').padStart(2, '0')}:${(parts[5] || '0').padStart(2, '0')}`; }
        parts = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
        if (parts) { return `${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}-${parts[3]} ${(parts[4] || '0').padStart(2, '0')}:${(parts[5] || '0').padStart(2, '0')}`; }
        const dObj = new Date(str);
        if (!isNaN(dObj.getTime())) { const p = (n) => n.toString().padStart(2, '0'); return `${p(dObj.getDate())}-${p(dObj.getMonth()+1)}-${dObj.getFullYear()} ${p(dObj.getHours())}:${p(dObj.getMinutes())}`; }
        return str;
    };

    const formatRemarks = (text) => {
        if (!text) return 'No remarks';
        let safeText = text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        return safeText.replace(urlRegex, function(url) {
             return `<br><a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="inline-flex items-center gap-1.5 bg-blue-600 text-white hover:bg-blue-700 text-[11px] font-bold px-3 py-1.5 rounded-md shadow transition-all my-1" style="text-decoration:none;"><i class="fas fa-external-link-alt"></i> Open URL</a><br>`;
        });
    };

    const formatDesc = (text) => {
        if (!text) return 'No description provided.';
        let safeText = text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        return safeText.replace(urlRegex, function(url) {
             return `<a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" class="inline-flex items-center gap-1.5 bg-indigo-100 text-indigo-700 hover:bg-indigo-200 text-[11px] font-bold px-3 py-1 rounded-md shadow-sm transition-all mx-1 my-1" style="text-decoration:none;"><i class="fas fa-external-link-alt"></i> Open URL</a>`;
        });
    };

    let html = '';
    dataToShow.forEach((t) => {
      let status = (t.status || "Planned").trim(); let isValidationRow = false;
      if (t.validationStatus === 'To be Validated') { status = 'To be Validated'; isValidationRow = true; }
      if (t.validationStatus === 'Complete' || t.validationStatus === 'Completed') { status = 'Complete'; }

      let badgeClass = 'bg-slate-100 text-slate-600 border-slate-200'; let statusIcon = '📋';
      if(status === 'Pending') { badgeClass = 'bg-red-50 text-red-600 border-red-100'; statusIcon = '⚠️'; }
      if(status === 'Done') { badgeClass = 'bg-green-50 text-green-600 border-green-100'; statusIcon = '✅'; }
      if(status === 'Complete') { badgeClass = 'bg-emerald-100 text-emerald-700 border-emerald-200 shadow-sm'; statusIcon = '🎉'; }
      if(status === 'To be Validated') { badgeClass = 'bg-orange-50 text-orange-600 border-orange-100 animate-pulse'; statusIcon = '⏳'; }
      if(status === 'Re-Open') { badgeClass = 'bg-yellow-50 text-yellow-600 border-yellow-200'; statusIcon = '↩️'; }
      if(status === 'Scope of Work') { badgeClass = 'bg-indigo-50 text-indigo-600 border-indigo-200'; statusIcon = '🔭'; }

      let cardClass = "task-card"; if (isValidationRow) cardClass += " card-validate";
      const now = new Date(); let expectedEnd = null;
      
      if (t.expectedEnd) {
          const str = String(t.expectedEnd).trim();
          let parts = str.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
          if (parts) { expectedEnd = new Date(parseInt(parts[1], 10), parseInt(parts[2], 10)-1, parseInt(parts[3], 10), parseInt(parts[4]||0), parseInt(parts[5]||0)); } 
          else { parts = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})(?:[T\s](\d{1,2}):(\d{1,2}))?/);
              if (parts) { expectedEnd = new Date(parseInt(parts[3], 10), parseInt(parts[2], 10)-1, parseInt(parts[1], 10), parseInt(parts[4]||0), parseInt(parts[5]||0)); } 
              else { expectedEnd = new Date(str); }
          }
      }
      if (status !== 'Scope of Work' && status !== 'Done' && status !== 'Complete' && status !== 'To be Validated' && expectedEnd && !isNaN(expectedEnd.getTime()) && now > expectedEnd) cardClass += " card-overdue";

      const isAdmin = State.currentUser.role === 'Admin';
      const currUser = (State.currentUser.name || "").trim().toLowerCase();
      const isDoer = (t.doer || "").trim().toLowerCase() === currUser;
      const isValidator = (t.validator || "").trim().toLowerCase() === currUser;
      const isAdminOverride = (isAdmin && (this.viewMode === 'Team' || this.viewMode === 'My Team'));
      const isTaskFinished = (status === 'Complete');
      const isValidating = (status === 'To be Validated');
      const displayFreq = t.frequency || t.freq || t.colFreq || 'One-Time';

      let perfHtml = '';
      if (t.performance && t.performance.text) {
          const finishedTime = t.doerDoneTimestamp ? formatDT(t.doerDoneTimestamp) : 'Unknown Time';
          if (t.performance.type === 'saved') perfHtml = `<div class="mb-4 bg-green-100 text-green-700 border border-green-200 rounded-lg p-3 text-center shadow-sm"><div class="text-xs font-bold uppercase tracking-wider">Great Job! Time Saved</div><div class="text-2xl font-bold my-1">⏱ ${t.performance.text}</div><div class="text-xs mt-1 opacity-75 border-t border-green-200 pt-1">Done: ${finishedTime}</div></div>`;
          else if (t.performance.type === 'delayed') perfHtml = `<div class="mb-4 bg-red-100 text-red-700 border border-red-200 rounded-lg p-3 text-center shadow-sm"><div class="text-xs font-bold uppercase tracking-wider">Delayed By</div><div class="text-2xl font-bold my-1">⏱ ${t.performance.text}</div><div class="text-xs mt-1 opacity-75 border-t border-red-200 pt-1">Done: ${finishedTime}</div></div>`;
      }

      let editTimeBtn = '';
      if (isValidator || isAdminOverride) {
          editTimeBtn = `<button onclick="window.MyTask.openEditTimeModal('${t.id}', '${t.leadTime || '000:00:00'}', '${t.startDateTime}')" class="ml-2 text-blue-500 hover:text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100 shadow-sm transition-all" title="Edit Lead Time"><i class="fas fa-edit"></i></button>`;
      }

      let mediaLinks = '';
      if(t.fileUrl) {
          const urls = t.fileUrl.split(',');
          urls.forEach((url, i) => {
              if(url.trim()) {
                  mediaLinks += `
                  <a href="${url.trim()}" target="_blank" class="group inline-flex items-center gap-2 bg-white border border-slate-200 hover:border-blue-300 hover:shadow-md rounded-lg p-1 pr-3 transition-all mb-2">
                      <div class="bg-blue-50 text-blue-500 rounded-md w-7 h-7 flex items-center justify-center"><i class="fas fa-file-alt"></i></div>
                      <span class="text-xs font-bold text-slate-600 group-hover:text-blue-600">File ${i+1}</span>
                  </a>`;
              }
          });
      }
      if(t.audioUrl) {
          mediaLinks += `
          <button onclick="window.MyTask.toggleAudio(this, '${t.audioUrl}')" class="group inline-flex items-center gap-2 bg-white border border-slate-200 hover:border-green-300 hover:shadow-md rounded-lg p-1 pr-3 transition-all mb-2">
              <div class="bg-green-50 text-green-500 rounded-md w-7 h-7 flex items-center justify-center"><i class="fas fa-volume-up"></i></div>
              <span class="text-xs font-bold text-slate-600 group-hover:text-green-600">Listen</span>
          </button>`;
      }

      let historyHtml = '';
      if (t.doerRemarks || t.doerAttachments) {
          let attHtml = '';
          if (t.doerAttachments) {
              t.doerAttachments.split(',').forEach((url, i) => { 
                  if(url.trim()) {
                      attHtml += `
                      <a href="${url.trim()}" target="_blank" class="group inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:border-indigo-300 hover:shadow-md rounded-md p-1 pr-2.5 transition-all mr-2 mb-2">
                          <div class="bg-indigo-50 text-indigo-500 rounded w-6 h-6 flex items-center justify-center text-[10px]"><i class="fas fa-paperclip"></i></div>
                          <span class="text-[11px] font-bold text-slate-600 group-hover:text-indigo-600">Proof ${i+1}</span>
                      </a>`;
                  }
              });
          }
          historyHtml += `<div class="mt-4 bg-slate-50 rounded-lg border border-slate-200 p-4"><div class="text-xs font-bold text-slate-400 uppercase mb-2">Doer Update</div><div class="text-sm text-slate-700 italic mb-3 whitespace-pre-wrap break-words">${formatRemarks(t.doerRemarks || 'No remarks')}</div><div class="flex flex-wrap">${attHtml}</div></div>`;
      }
      
      if (t.validatorRemarks) {
          let remarkTitle = "Validator Feedback";
          let remarkBg = "bg-orange-50 border-orange-200 text-orange-400";
          if (status === 'Complete') { remarkBg = "bg-green-50 border-green-200 text-green-600"; remarkTitle = "Completion Note"; } 
          else if (status === 'Pending' || status === 'Re-Open') { remarkBg = "bg-red-50 border-red-200 text-red-600"; remarkTitle = "⚠️ Re-Opened Reason"; }
          historyHtml += `<div class="mt-4 rounded-lg border p-4 ${remarkBg}"><div class="text-xs font-bold uppercase mb-2">${remarkTitle}</div><div class="text-sm text-slate-700 italic whitespace-pre-wrap break-words">${formatRemarks(t.validatorRemarks || '')}</div></div>`;
      }

      let inputZoneHtml = ''; let actionButtonsHtml = ''; let showInputs = false; let showAttachments = true;
      let inputLabel = "Your Remarks"; let inputBg = "bg-white";
      if (status === 'Scope of Work') {
          inputZoneHtml = `<div class="h-full w-full flex flex-col items-center justify-center text-slate-400 bg-indigo-50 rounded-xl border-2 border-dashed border-indigo-200 p-6"><i class="fas fa-telescope text-3xl mb-3 text-indigo-300"></i><span class="text-sm font-bold uppercase tracking-wider text-indigo-500">Scope of Work</span><span class="text-xs text-indigo-400 mt-1 text-center">Task is not planned yet. No actions can be taken.</span></div>`;
          showInputs = false;
      }
      else if (isValidating && (isValidator || isAdminOverride)) {
          showInputs = true; showAttachments = false; 
          inputLabel = "Validator Remarks"; inputBg = "bg-orange-50";
          actionButtonsHtml = `<div class="flex flex-col gap-3 mt-4 pt-4 border-t border-slate-200"><button id="btn-complete-${t.id}" disabled onclick="window.MyTask.updateStatus('${t.id}', 'Complete')" class="w-full bg-green-600 text-white font-bold py-3 rounded-lg opacity-50 cursor-not-allowed transition-all shadow-sm text-base">✅ Complete</button><button id="btn-reopen-${t.id}" disabled onclick="window.MyTask.openReopenModal('${t.id}')" class="w-full bg-yellow-400 text-black font-bold py-3 rounded-lg opacity-50 cursor-not-allowed transition-all shadow-sm text-base">⚠️ Re-Open</button><div id="lock-msg-${t.id}" class="text-xs text-red-500 font-bold mt-1 text-center bg-red-50 py-2 rounded">🔒 Remarks required for Validation</div></div>`;
      } 
      else if (!isTaskFinished && !isValidating && (isDoer || isAdminOverride)) {
          if(status === 'Done' && isDoer) {
               inputZoneHtml = `<div class="h-full flex flex-col justify-center gap-4">${perfHtml}<div class="text-center p-6 bg-orange-50 rounded-lg border border-dashed border-orange-200"><div class="text-3xl animate-pulse mb-2">⏳</div><div class="text-sm font-bold text-orange-600">Waiting for Validator</div></div></div>`;
          } else {
              showInputs = true; showAttachments = true;
              inputLabel = isDoer ? "Work Remarks" : "Admin Override Remarks";
              actionButtonsHtml = `<div class="mt-4 pt-4 border-t border-slate-200"><button id="btn-done-${t.id}" disabled onclick="window.MyTask.updateStatus('${t.id}', 'Done')" class="w-full bg-blue-600 text-white font-bold py-3 rounded-lg opacity-50 cursor-not-allowed transition-all shadow-sm text-base">${isDoer ? '✅ Submit Done' : '⚡ Admin: Mark Done'}</button><div id="lock-msg-${t.id}" class="text-xs text-red-500 font-bold mt-1 text-center bg-red-50 py-2 rounded">🔒 Remarks required to Submit</div></div>`;
          }
      }

      if (isValidator || isAdminOverride || isDoer) {
          let invalidBtn = `<button id="btn-invalid-${t.id}" onclick="window.MyTask.markTaskInvalid('${t.id}')" class="w-full bg-red-50 text-red-600 border border-red-200 hover:bg-red-600 hover:text-white font-bold py-2 mt-2 rounded-lg transition-all shadow-sm text-base">🚫 Mark Invalid</button>`;
          if (actionButtonsHtml) {
              actionButtonsHtml = actionButtonsHtml.replace(/<\/div>$/, invalidBtn + '</div>');
          } else {
              actionButtonsHtml = `<div class="flex flex-col gap-3 mt-4 pt-4 border-t border-slate-200">${invalidBtn}</div>`;
          }
      }

      if (!inputZoneHtml && !actionButtonsHtml) {
          inputZoneHtml = `<div class="h-full w-full flex flex-col items-center justify-center text-slate-400 bg-slate-50 rounded-xl border-2 border-dashed border-slate-200 p-6"><i class="fas fa-lock text-3xl mb-3 text-slate-300"></i><span class="text-sm font-bold uppercase tracking-wider text-slate-500">View Only</span><span class="text-xs text-slate-400 mt-1 text-center">No actions are required from your side.</span></div>`;
      }

      if (showInputs) {
          inputZoneHtml = `<div class="mb-4">${!showAttachments ? perfHtml : ''}<label class="block text-sm font-bold text-slate-500 uppercase mb-1">${inputLabel}</label><textarea id="rem-${t.id}" class="task-input ${inputBg}" rows="3" placeholder="Type here..." oninput="window.MyTask.saveRemark('${t.id}', this.value)"></textarea></div>`;
          if (showAttachments) {
              inputZoneHtml += `<div class="mb-4"><div class="flex justify-between items-center mb-1"><label class="block text-sm font-bold text-slate-500 uppercase">Attachments (Max 10)</label></div><label class="flex items-center justify-center w-full px-4 py-3 bg-white text-slate-600 rounded-lg shadow-sm border border-slate-300 cursor-pointer hover:bg-slate-50 transition"><span class="text-sm font-bold">+ Upload Files</span><input type='file' class="hidden" multiple onchange="window.MyTask.handleFileSelect(this, '${t.id}')" /></label><div id="file-list-${t.id}" class="mt-2 flex flex-wrap gap-1"></div></div>`;
          }
      } else if (isValidating && isDoer && !isAdminOverride) {
            inputZoneHtml = `<div class="h-full flex flex-col justify-center gap-4">${perfHtml}<div class="text-center p-6 bg-orange-50 rounded-lg border border-dashed border-orange-200"><div class="text-3xl animate-pulse mb-2">⏳</div><div class="text-sm font-bold text-orange-600">Waiting for Validator</div></div></div>`;
      } else if (status === 'Complete') {
            inputZoneHtml = `<div class="h-full flex flex-col justify-center gap-4">${perfHtml}<div class="text-center p-6 bg-emerald-50 rounded-lg border border-emerald-200 shadow-sm"><div class="text-4xl mb-2">✅</div><div class="text-base font-bold text-emerald-700 uppercase tracking-wide">Task Validated & Closed</div><div class="text-sm text-emerald-600 font-bold mt-1">${t.doneTimestamp ? formatDT(t.doneTimestamp) : ""}</div></div></div>`;
      }

      const safeTitle = encodeURIComponent(t.title || '').replace(/'/g, "%27");
      const safeDesc = encodeURIComponent(t.desc || '').replace(/'/g, "%27");
      const safeCommentId = String(t.commentId || t.id).replace(/["'\s]/g, '').replace(/\.0$/, '');

      const commentSectionHtml = `
        <div class="flex flex-col bg-white rounded-xl border border-slate-200 shadow-sm w-full" style="height: 420px;">
            <div class="flex justify-between items-center bg-slate-50 p-3 border-b border-slate-200 shrink-0 rounded-t-xl">
                <span class="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-2"><i class="fas fa-comments text-indigo-500"></i> Discussion</span>
                <button onclick="window.MyTask.openMainComposer('${t.id}', '${safeCommentId}', '${safeTitle}', '${safeDesc}')" class="bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-md shadow-sm transition-all uppercase shrink-0">+ New Thread</button>
            </div>
            <div class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/40 scrollbar-thin rounded-b-xl" id="comments-body-${t.id}">
                <div class="flex justify-center py-10"><div class="animate-pulse text-slate-400 text-xs italic">Fetching conversation...</div></div>
            </div>
        </div>`;

      html += `<div id="task-card-${t.id}" class="${cardClass} overflow-hidden">
        <div class="px-6 py-5 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
          <div class="flex items-center gap-4">
            
            <!-- 👇 UPDATED: Task ID and MID Badge Group 👇 -->
            <div class="flex items-center">
                <span class="font-mono text-sm font-bold text-slate-400">#${t.id}</span>
                ${t.masterId ? `<span class="bg-indigo-100 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded text-[10px] font-bold shadow-sm ml-2">MID: ${t.masterId}</span>` : ''}
            </div>
            <!-- 👆 END UPDATE 👆 -->

            <span class="px-3 py-1 rounded text-xs font-bold bg-blue-100 text-blue-700 uppercase tracking-wider">${t.taskType || 'Task'}</span>
            <span class="px-3 py-1 rounded text-xs font-bold bg-purple-100 text-purple-700 uppercase tracking-wider">${displayFreq}</span>
            <span class="px-3 py-1 rounded text-xs font-bold bg-slate-200 text-slate-700 uppercase tracking-wider">${t.team || 'No Team'}</span>
          </div>
          <span class="px-4 py-2 rounded-full text-sm font-bold uppercase tracking-wide border ${badgeClass} flex items-center gap-2">${statusIcon} ${status}</span>
        </div>

        <div class="p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div class="lg:col-span-5 flex flex-col">
            <h3 class="text-2xl font-bold text-slate-800 mb-3 leading-tight">${t.title}</h3>
            <p class="text-slate-600 text-base leading-relaxed mb-6 bg-white p-4 rounded-lg border border-slate-100 shadow-sm whitespace-pre-line">${formatDesc(t.desc)}</p>
            <div class="grid grid-cols-2 xl:grid-cols-3 gap-3 mb-6 text-sm">
              <div class="bg-slate-50 p-3 rounded border border-slate-100"><span class="block text-xs font-bold text-slate-400 uppercase mb-1">Start Time</span><span class="font-medium text-slate-700 text-sm">${formatDT(t.startDateTime)}</span></div>
              <div class="bg-slate-50 p-3 rounded border border-slate-100"><span class="block text-xs font-bold text-slate-400 uppercase mb-1">Lead Time</span><span class="font-medium text-slate-700 text-sm flex items-center">${t.leadTime || '00:00:00'} ${editTimeBtn}</span></div>
              <div class="bg-slate-50 p-3 rounded border border-slate-100"><span class="block text-xs font-bold text-slate-400 uppercase mb-1">Expected End</span><span class="font-medium text-slate-700 text-sm">${formatDT(t.expectedEnd)}</span></div>
              <div class="bg-slate-50 p-3 rounded border border-slate-100"><span class="block text-xs font-bold text-slate-400 uppercase mb-1">Doer</span><span class="font-bold text-slate-800 text-sm">${t.doer}</span></div>
              <div class="bg-slate-50 p-3 rounded border border-slate-100"><span class="block text-xs font-bold text-slate-400 uppercase mb-1">Validator</span><span class="font-bold text-slate-800 text-sm">${t.validator || '-'}</span></div>
            </div>
            <div class="flex flex-wrap mb-2">${mediaLinks}</div>
            ${historyHtml}
          </div>
          <div class="lg:col-span-4 flex flex-col h-full">${commentSectionHtml}</div>
          <div class="lg:col-span-3 flex flex-col h-full bg-slate-50/50 rounded-xl border border-slate-100 p-6"><div class="flex-grow">${inputZoneHtml}</div>${actionButtonsHtml}</div>
        </div>
      </div>`;
    });
    
    container.innerHTML = html;
    dataToShow.forEach(t => { 
        if(this.filesStore[t.id]) this.renderFileList(t.id); 
        const remInput = document.getElementById(`rem-${t.id}`); 
        if(remInput && this.remarksStore[t.id]) remInput.value = this.remarksStore[t.id]; 
        this.validateInputs(t.id); 
        this.loadTaskComments(t.id, String(t.commentId || t.id).replace(/["'\s]/g, '').replace(/\.0$/, ''), false); 
    });
  },

  handleComposerFileSelect: function(input, context) {
      const newFiles = Array.from(input.files);
      if (!newFiles.length) return;

      const state = context === 'main' ? this.modalState : this.replyState;
      if (!state.fileObjs) state.fileObjs = [];

      if (state.fileObjs.length + newFiles.length > 10) {
          alert("Maximum 10 files allowed!");
          return;
      }

      let processedCount = 0;
      newFiles.forEach(file => {
          const reader = new FileReader();
          reader.onload = (e) => {
              state.fileObjs.push({ name: file.name, mimeType: file.type, data: e.target.result.split(',')[1] });
              processedCount++;
              if (processedCount === newFiles.length) {
                  this.renderComposerFileList(context);
              }
          };
          reader.readAsDataURL(file);
      });
      input.value = ""; 
  },

  renderComposerFileList: function(context) {
      const state = context === 'main' ? this.modalState : this.replyState;
      const container = document.getElementById(context === 'main' ? 'main-file-preview-name' : 'reply-file-preview-name');
      const clearBtn = document.getElementById(context === 'main' ? 'main-file-clear' : 'reply-file-clear');

      if (!container) return;
      container.innerHTML = '';

      if(state.fileObjs && state.fileObjs.length > 0) {
          state.fileObjs.forEach((f, i) => {
              container.innerHTML += `<div class="inline-flex items-center gap-1 bg-slate-200 px-2 py-1 rounded text-[10px] font-bold text-slate-700 m-1"><span class="truncate max-w-[100px]" title="${f.name}">${f.name}</span><button type="button" onclick="window.MyTask.removeComposerFile('${context}', ${i})" class="text-red-500 hover:text-red-700 ml-1">×</button></div>`;
          });
          if(clearBtn) clearBtn.classList.remove('hidden');
      } else {
          if(clearBtn) clearBtn.classList.add('hidden');
      }
  },

  removeComposerFile: function(context, index) {
      const state = context === 'main' ? this.modalState : this.replyState;
      state.fileObjs.splice(index, 1);
      this.renderComposerFileList(context);
  },

  clearComposerFile: function(context) {
      if (context === 'main') {
          this.modalState.fileObjs = [];
          const input = document.getElementById('main-composer-file');
          if(input) input.value = '';
      } else {
          this.replyState.fileObjs = [];
          const input = document.getElementById('reply-composer-file');
          if(input) input.value = '';
      }
      this.renderComposerFileList(context);
  },

  setupMentionListeners: function(inputId, dropdownId, context) {
       const inputEl = document.getElementById(inputId);
       const dropdownEl = document.getElementById(dropdownId);
       if(!inputEl || !dropdownEl) return;

       inputEl.addEventListener('focus', () => { this.mentionState.inputEl = inputEl; this.mentionState.dropdownEl = dropdownEl; });

       inputEl.addEventListener('keydown', (e) => {
           this.handleMentionKeys(e);
           const sel = window.getSelection();
           let isTypingMention = false;
           if (sel.rangeCount > 0 && sel.getRangeAt(0).startContainer.nodeType === Node.TEXT_NODE) {
               const text = sel.getRangeAt(0).startContainer.textContent.substring(0, sel.getRangeAt(0).startOffset);
               if (text.split(/[\s]+/).pop().startsWith('@')) isTypingMention = true;
           }
           if (e.key.length > 1 || e.key === '@' || e.ctrlKey || e.metaKey || e.altKey) return;
           const state = context === 'main' ? this.modalState : this.replyState;
           if (!inputEl.querySelector('.mention-bubble') && !isTypingMention) { e.preventDefault(); return; }
           if (state.mode === 'DIFFERENT' && !isTypingMention) { e.preventDefault(); return; }
       });

       inputEl.addEventListener('input', (e) => {
           this.mentionState.active = true; this.handleMentions(inputEl);
           this.syncComposerStateWithDOM(context); this.validateComposer(context);
       });
       
       inputEl.addEventListener('paste', (e) => {
           if(!inputEl.querySelector('.mention-bubble')) { e.preventDefault(); alert("Please tag a @user first before pasting."); } 
           else if ((context === 'main' ? this.modalState : this.replyState).mode === 'DIFFERENT') { e.preventDefault(); }
       });
  },

  handleMentions: function(inputEl) {
      const selection = window.getSelection();
      if (!selection.rangeCount || !inputEl.contains(selection.anchorNode)) return;
      const textUpToCursor = selection.getRangeAt(0).startContainer.textContent.substring(0, selection.getRangeAt(0).startOffset);
      const atMatch = textUpToCursor.match(/(?:^|\s)@(\w*)$/);
      
      if (atMatch) {
          this.mentionState.startPos = textUpToCursor.lastIndexOf('@');
          this.mentionState.query = atMatch[1].toLowerCase();
          const filteredUsers = this.usersList.filter(u => u.name.toLowerCase().includes(this.mentionState.query) || u.email.toLowerCase().includes(this.mentionState.query));
          if (filteredUsers.length > 0) this.showMentionDropdown(filteredUsers);
          else if(this.mentionState.dropdownEl) this.mentionState.dropdownEl.classList.add('hidden');
      } else { if(this.mentionState.dropdownEl) this.mentionState.dropdownEl.classList.add('hidden'); }
  },

  showMentionDropdown: function(users) {
      if (!this.mentionState.dropdownEl) return;
      const escapeHTML = (s) => { const p = document.createElement('p'); p.appendChild(document.createTextNode(s||'')); return p.innerHTML; };
      this.mentionState.dropdownEl.innerHTML = users.map((user) => `<div class="mention-option" data-name="${escapeHTML(user.name)}" data-email="${escapeHTML(user.email)}"><div class="font-bold text-sm">${escapeHTML(user.name)}</div><div class="text-xs text-gray-500">${escapeHTML(user.email)}</div></div>`).join('');
      this.mentionState.dropdownEl.querySelectorAll('.mention-option').forEach(opt => opt.addEventListener('click', (e) => this.selectMention(e.currentTarget.dataset.name, e.currentTarget.dataset.email)));
      this.mentionState.dropdownEl.classList.remove('hidden');
      if (this.mentionState.dropdownEl.children.length > 0) this.mentionState.dropdownEl.children[0].classList.add('selected');
  },

  selectMention: function(name, email) {
      const inputEl = this.mentionState.inputEl;
      if (!inputEl) return;
      inputEl.focus();
      const selection = window.getSelection();
      if (!selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      const walker = document.createTreeWalker(inputEl, NodeFilter.SHOW_TEXT, null, false);
      let node;
      while (node = walker.nextNode()) {
        const atIndex = node.nodeValue.lastIndexOf('@' + this.mentionState.query);
        if (atIndex !== -1) { range.setStart(node, atIndex); range.setEnd(node, atIndex + this.mentionState.query.length + 1); break; }
      }
      range.deleteContents();
      
      const bubble = document.createElement('span');
      bubble.className = 'mention-bubble'; bubble.setAttribute('contenteditable', 'false'); bubble.setAttribute('data-email', email); bubble.textContent = `@${name}`;
      
      range.insertNode(bubble); range.setStartAfter(bubble); range.collapse(true);
      selection.removeAllRanges(); selection.addRange(range);
      document.execCommand('insertText', false, ' ');
      
      if (this.mentionState.dropdownEl) this.mentionState.dropdownEl.classList.add('hidden');
      const context = inputEl.id.includes('main') ? 'main' : 'reply';
      this.syncComposerStateWithDOM(context); this.validateComposer(context);
  },

  handleMentionKeys: function(e) {
      if (!this.mentionState.active || !this.mentionState.dropdownEl || this.mentionState.dropdownEl.classList.contains('hidden')) return;
      const options = Array.from(this.mentionState.dropdownEl.children);
      if (options.length === 0) return;
      let currentIndex = options.findIndex(opt => opt.classList.contains('selected'));
      
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); options[currentIndex]?.classList.remove('selected');
        const nextIndex = e.key === 'ArrowDown' ? (currentIndex + 1) % options.length : (currentIndex - 1 + options.length) % options.length;
        options[nextIndex]?.classList.add('selected'); options[nextIndex]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (currentIndex > -1) this.selectMention(options[currentIndex].dataset.name, options[currentIndex].dataset.email);
        this.mentionState.dropdownEl.classList.add('hidden');
      } else if (e.key === 'Escape') { this.mentionState.dropdownEl.classList.add('hidden'); }
  },

  syncComposerStateWithDOM: function(context) {
      const state = context === 'main' ? this.modalState : this.replyState;
      const bubbles = document.getElementById(context === 'main' ? 'modal-comment-input' : 'modal-reply-input').querySelectorAll('.mention-bubble');
      const currentEmails = Array.from(bubbles).map(b => b.getAttribute('data-email'));
      
      let newRecipients = [];
      let isChanged = false;
      currentEmails.forEach(email => {
          const existing = (state.recipients || []).find(r => r.email === email);
          if (existing) newRecipients.push(existing);
          else {
              isChanged = true;
              const bNode = Array.from(bubbles).find(b => b.getAttribute('data-email') === email);
              newRecipients.push({ name: bNode ? bNode.textContent.replace('@', '') : 'User', email: email, type: null, customText: '' });
          }
      });

      if (newRecipients.length !== (state.recipients || []).length) isChanged = true;
      state.recipients = newRecipients;
      if (isChanged) this.renderDynamicComposerUI(context);
  },

  renderDynamicComposerUI: function(context) {
      const isMain = context === 'main';
      const state = isMain ? this.modalState : this.replyState;
      const container = document.getElementById(isMain ? 'dynamic-type-area-main' : 'dynamic-type-area-reply');
      if (!container) return;

      if (!state.isUserSelected) { state.globalType = null; state.recipients.forEach(r => r.type = null); }
      if (state.recipients.length === 0) { container.innerHTML = ''; return; }

      if (state.recipients.length === 1) {
          container.innerHTML = `<div class="flex items-center gap-4 border border-slate-200 bg-white p-3 rounded-lg shadow-sm"><span class="text-xs font-bold text-slate-500 uppercase tracking-wider">Action for ${state.recipients[0].name}:</span><button onclick="window.MyTask.setGlobalType('Ask', '${context}')" class="type-bubble ${state.globalType === 'Ask' ? 'selected-ask' : ''}">Ask</button><button onclick="window.MyTask.setGlobalType('${isMain ? 'Message' : 'Reply'}', '${context}')" class="type-bubble ${state.globalType === (isMain ? 'Message' : 'Reply') ? 'selected-msg' : ''}">${isMain ? 'Message' : 'Reply'}</button></div>`;
          return;
      }

      container.innerHTML = `<div class="flex flex-col gap-2 mt-2 border border-slate-200 bg-white p-4 rounded-lg shadow-sm"><div class="flex items-center justify-between border-b pb-3 mb-2"><span class="text-xs font-bold text-slate-500 uppercase">Recipients (${state.recipients.length})</span><div class="flex bg-slate-100 rounded-lg p-1"><button onclick="window.MyTask.setComposerMode('SAME', '${context}')" class="px-4 py-1 text-xs rounded-md font-semibold transition-colors ${state.mode === 'SAME' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}">Same Message</button><button onclick="window.MyTask.setComposerMode('DIFFERENT', '${context}')" class="px-4 py-1 text-xs rounded-md font-semibold transition-colors ${state.mode === 'DIFFERENT' ? 'bg-white shadow text-purple-600' : 'text-slate-500'}">Different Messages</button></div></div>${this.renderMultiUserContent(context)}</div>`;
  },

  renderMultiUserContent: function(context) {
      const state = context === 'main' ? this.modalState : this.replyState;
      const defType = context === 'main' ? 'Message' : 'Reply';
      if (state.mode === 'SAME') return `<div class="flex items-center gap-4 py-2"><span class="text-xs text-slate-400 font-bold uppercase">Action for all:</span><button onclick="window.MyTask.setGlobalType('Ask', '${context}')" class="type-bubble ${state.globalType === 'Ask' ? 'selected-ask' : ''}">Ask All</button><button onclick="window.MyTask.setGlobalType('${defType}', '${context}')" class="type-bubble ${state.globalType === defType ? 'selected-msg' : ''}">${defType} All</button></div>`;
      
      return state.recipients.map((r, idx) => `<div class="mini-composer-card"><div class="flex justify-between items-center mb-2"><span class="font-bold text-sm text-slate-700">@${r.name}</span><div class="flex gap-2"><button onclick="window.MyTask.setUserType(${idx}, 'Ask', '${context}')" class="px-3 py-1 text-xs rounded-full border ${r.type === 'Ask' ? 'bg-green-100 text-green-700 border-green-200' : 'bg-slate-50 border-slate-200'} font-bold">Ask</button><button onclick="window.MyTask.setUserType(${idx}, '${defType}', '${context}')" class="px-3 py-1 text-xs rounded-full border ${r.type === defType ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-slate-50 border-slate-200'} font-bold">${defType}</button></div></div><textarea oninput="window.MyTask.setUserText(${idx}, this.value, '${context}')" placeholder="Custom message for ${r.name.split(' ')[0]}..." class="mini-input" rows="2">${r.customText || ''}</textarea></div>`).join('');
  },

  setGlobalType: function(t, c) { const s = c === 'main' ? this.modalState : this.replyState; s.globalType = t; s.recipients.forEach(r => r.type = t); s.isUserSelected = true; this.renderDynamicComposerUI(c); this.validateComposer(c); },
  setComposerMode: function(m, c) { const s = c === 'main' ? this.modalState : this.replyState; s.mode = m; this.renderDynamicComposerUI(c); this.validateComposer(c); },
  setUserType: function(i, t, c) { const s = c === 'main' ? this.modalState : this.replyState; if(s.recipients[i]) { s.recipients[i].type = t; s.isUserSelected = true; this.renderDynamicComposerUI(c); this.validateComposer(c); } },
  setUserText: function(i, t, c) { const s = c === 'main' ? this.modalState : this.replyState; if(s.recipients[i]) { s.recipients[i].customText = t; this.validateComposer(c); } },

  getSubmissionData: function(inputEl) {
      const bubbles = inputEl.querySelectorAll('.mention-bubble');
      const mentionedEmails = [];
      bubbles.forEach(b => mentionedEmails.push(b.getAttribute('data-email')));
      const clone = inputEl.cloneNode(true);
      clone.querySelectorAll('.mention-bubble').forEach(b => b.replaceWith(b.textContent));
      return { textForSheet: (clone.innerText || clone.textContent).trim(), mentionedEmails };
  },

  validateComposer: function(context) {
      const isMain = context === 'main';
      const inputEl = document.getElementById(isMain ? 'modal-comment-input' : 'modal-reply-input');
      const btn = document.getElementById(isMain ? 'modal-send-btn' : 'modal-reply-btn');
      const state = isMain ? this.modalState : this.replyState;
      
      const hasBubble = !!inputEl.querySelector('.mention-bubble');
      let typeSelected = false, hasText = false;

      if (state.mode === 'SAME') {
          typeSelected = !!state.globalType;
          hasText = inputEl.textContent.replace(/@\w*/g, '').trim().length > 0;
      } else {
          typeSelected = state.recipients.length > 0 && state.recipients.every(r => r.type);
          hasText = state.recipients.some(r => r.customText && r.customText.trim().length > 0);
      }

      if (hasBubble && typeSelected && hasText) { btn.disabled = false; btn.classList.remove('opacity-50', 'cursor-not-allowed'); } 
      else { btn.disabled = true; btn.classList.add('opacity-50', 'cursor-not-allowed'); }
  },

  loadTaskComments: function(taskId, commentId, shouldScroll = false) {
    const body = document.getElementById(`comments-body-${taskId}`);
    if (!body) return;
    const cleanId = String(commentId || taskId).replace(/["'\s]/g, '').replace(/\.0$/, '');
    
    body.innerHTML = '<div class="flex justify-center py-10"><div class="animate-pulse text-slate-400 text-xs italic">Fetching conversation...</div></div>';

    google.script.run
      .withSuccessHandler((comments) => {
        if (!comments || comments.length === 0) { body.innerHTML = '<div class="text-center py-10 text-slate-400 text-xs italic">No discussion yet. Start a new thread!</div>'; return; }
        const threadsMap = {};
        comments.forEach(c => { const tId = c.threadId || `T-${c.id}`; if (!threadsMap[tId]) threadsMap[tId] = { id: tId, items: [], startTime: new Date(c.timestamp) }; threadsMap[tId].items.push(c); });

        let html = '';
        Object.values(threadsMap).sort((a, b) => a.startTime - b.startTime).forEach(group => {
          const threadItems = group.items;
          threadItems.forEach(item => { item.children = []; });
          const roots = [];
          threadItems.forEach(item => {
            if (item.type === 'Reply' && item.askId) {
              const parentAsk = threadItems.find(p => p.type === 'Ask' && String(p.askId) === String(item.askId));
              if (parentAsk) parentAsk.children.push(item); else roots.push(item);
            } else { roots.push(item); }
          });
          roots.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
          html += this.renderThreadRecursive(roots, taskId, cleanId);
        });
        body.innerHTML = html;
        
        if (shouldScroll) {
            setTimeout(() => {
              const nodes = body.querySelectorAll('.comment-node');
              if (nodes.length > 0) {
                let latestNode = null, maxTime = 0;
                nodes.forEach(node => {
                  const t = parseInt(node.getAttribute('data-timestamp')) || 0;
                  if (t > maxTime) { maxTime = t; latestNode = node; }
                });
                if (latestNode) {
                  body.scrollTo({ top: latestNode.offsetTop, behavior: 'smooth' });
                  const msgBox = latestNode.firstElementChild;
                  if(msgBox) { msgBox.style.boxShadow = "0 0 0 3px #6366f1"; setTimeout(() => { msgBox.style.boxShadow = "0 1px 2px 0 rgba(0, 0, 0, 0.05)"; }, 2000); }
                } else { body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' }); }
              }
            }, 150);
        }
      }).withFailureHandler((err) => { body.innerHTML = `<div class="text-red-400 text-[10px]">Error loading comments</div>`; }).getCommentsOnly(cleanId);
  },

  renderThreadRecursive: function(comments, taskId, commentId, level=0) {
    if (!comments || !comments.length) return '';
    return comments.map(c => {
      let indentClass = level > 0 ? 'ml-6 border-l-2 border-indigo-100 pl-4' : '';
      let badgeClass = 'bg-slate-100 text-slate-600 border-slate-200';
      if (c.type === 'Ask') badgeClass = 'bg-green-100 text-green-700 border-green-200';
      if (c.type === 'Reply') badgeClass = 'bg-purple-100 text-purple-700 border-purple-200';

      let attachmentHtml = '';
      if (c.attachment) {
         attachmentHtml = '<div class="mt-2 flex flex-wrap gap-1">';
         c.attachment.split(',').forEach((url, i) => {
            if(url.trim()) {
               attachmentHtml += `<a href="${url.trim()}" target="_blank" class="inline-flex items-center gap-1 bg-white border border-slate-200 hover:border-indigo-300 hover:shadow-md rounded px-2 py-0.5 text-[10px] font-bold text-slate-600 transition-all"><i class="fas fa-paperclip text-indigo-400"></i> File ${i+1}</a>`;
            }
         });
         attachmentHtml += '</div>';
      }

      let threadColor = level === 0 ? (c.threadColor || '#ffffff') : 'transparent';
      
      const urlRegex = /(https?:\/\/[^\s]+)/g;
      const formattedText = (c.text || '').replace(urlRegex, function(url) {
          return `<a href="${url}" target="_blank" class="inline-flex items-center gap-1 bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded text-[10px] font-bold shadow-sm hover:bg-indigo-200 transition-all mx-1"><i class="fas fa-external-link-alt"></i> Open URL</a>`;
      });

      return `<div class="mb-3 animate-fade-in ${indentClass}">
        <div class="p-3 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden" style="background-color: ${threadColor};">
           <div class="flex justify-between items-start mb-1 border-b border-black/5 pb-1">
               <div class="flex items-center gap-2"><span class="text-[11px] font-extrabold uppercase">${(c.sender || 'User').split('@')[0]}</span><span class="text-[9px] font-bold px-2 py-0.5 rounded-full border ${badgeClass}">${c.type || 'Message'}</span>${(c.type==='Ask'||c.type==='Reply') && c.askId ? `<span class="text-[9px] font-mono text-slate-400">#${c.askId}</span>` : ''}</div>
               <span class="text-[9px] font-bold text-slate-500 bg-white/50 px-2 py-0.5 rounded-full">T: ${c.threadId || ''}</span>
           </div>
           <div class="text-slate-800 text-sm leading-relaxed mt-1 break-words">${formattedText}</div>
           ${attachmentHtml}
           <div class="flex justify-between items-end mt-2 pt-1">
              <span class="text-[10px] opacity-60">${c.timestamp ? new Date(c.timestamp).toLocaleString() : ''}</span>
              <button onclick="window.MyTask.openReplyModal('${String(taskId).replace(/'/g, "\\'")}', '${String(commentId).replace(/'/g, "\\'")}', '${(c.askId||'').replace(/'/g, "\\'")}', '${(c.threadId||'').replace(/'/g, "\\'")}', '${(c.sender||'').split('@')[0].replace(/'/g, "\\'")}')" class="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 px-3 py-1 bg-white/80 rounded border border-indigo-100 hover:bg-white transition-all shadow-sm">Reply</button>
           </div>
        </div>
        ${c.children && c.children.length ? this.renderThreadRecursive(c.children, taskId, commentId, level + 1) : ''}
      </div>`;
    }).join('');
  },

  openMainComposer: function(taskId, commentId, encodedTitle, encodedDesc) {
    this.modalState = { taskId, commentId, taskTitle: decodeURIComponent(encodedTitle), taskDesc: decodeURIComponent(encodedDesc), recipients: [], mode: 'SAME', globalType: null, isUserSelected: false, fileObjs: [] };
    document.getElementById('main-composer-info').innerText = `Task #${taskId}`;
    document.getElementById('modal-comment-input').innerHTML = ''; document.getElementById('dynamic-type-area-main').innerHTML = '';
    this.clearComposerFile('main');
    document.getElementById('mainComposerModal').classList.remove('hidden');
    const btn = document.getElementById('modal-send-btn'); if (btn) btn.innerText = "Send";
    this.validateComposer('main');
    setTimeout(() => document.getElementById('modal-comment-input').focus(), 100);
  },
  closeMainComposer: function() { document.getElementById('mainComposerModal').classList.add('hidden'); },

  submitMainThread: function() {
    const { textForSheet } = this.getSubmissionData(document.getElementById('modal-comment-input'));
    const btn = document.getElementById('modal-send-btn');
    btn.disabled = true; btn.innerText = (this.modalState.fileObjs && this.modalState.fileObjs.length > 0) ? "Uploading & Sending..." : "Sending...";

    const basePayload = { commentId: this.modalState.commentId, taskId: this.modalState.taskId, taskTitle: this.modalState.taskTitle, taskDesc: this.modalState.taskDesc, sender: (State.currentUser && State.currentUser.email) ? State.currentUser.email : (State.currentUser.name || 'User'), fileDataArray: this.modalState.fileObjs };
    const finalPayload = this.modalState.mode === 'DIFFERENT' ? this.modalState.recipients.map(r => ({ ...basePayload, text: r.customText || textForSheet, receiver: r.email, mentionType: r.type })) : { ...basePayload, text: textForSheet, receiver: this.modalState.recipients.map(r=>r.email).join(','), mentionType: this.modalState.globalType };

    google.script.run.withSuccessHandler(() => { btn.innerText = "Send"; this.closeMainComposer(); this.loadTaskComments(this.modalState.taskId, this.modalState.commentId, true); this.loadPendingAsks(); }).withFailureHandler((err) => { alert("Error sending message: " + err.message); btn.innerText = "Send"; btn.disabled = false; }).addNewComment(finalPayload);
  },

  openReplyModal: function(taskId, commentId, askId, threadId, senderName) {
    this.replyState = { taskId, commentId, parentAskId: askId, threadId, recipients: [], mode: 'SAME', globalType: null, isUserSelected: false, fileObjs: [] };
    document.getElementById('reply-modal-title').innerText = `Reply to ${senderName}`;
    document.getElementById('modal-reply-input').innerHTML = ''; document.getElementById('dynamic-type-area-reply').innerHTML = '';
    this.clearComposerFile('reply');
    document.getElementById('replyModal').classList.remove('hidden');
    const btn = document.getElementById('modal-reply-btn'); if (btn) btn.innerText = "Send";
    this.validateComposer('reply'); setTimeout(() => document.getElementById('modal-reply-input').focus(), 100);
  },
  closeReplyModal: function() { document.getElementById('replyModal').classList.add('hidden'); },

  submitReply: function() {
    const { textForSheet } = this.getSubmissionData(document.getElementById('modal-reply-input'));
    const btn = document.getElementById('modal-reply-btn');
    btn.disabled = true; btn.innerText = (this.replyState.fileObjs && this.replyState.fileObjs.length > 0) ? "Uploading & Sending..." : "Sending...";

    const type = this.replyState.globalType || "Message"; 
    const receiver = this.replyState.recipients.map(r=>r.email).join(',');
    const authUserName = (State.currentUser && State.currentUser.name) ? State.currentUser.name : "Unknown User";

    google.script.run.withSuccessHandler(() => { btn.innerText = "Send"; this.closeReplyModal(); this.loadTaskComments(this.replyState.taskId, this.replyState.commentId, true); this.loadPendingAsks(); }).withFailureHandler((err) => { alert("Error sending reply: " + err.message); btn.innerText = "Send"; btn.disabled = false; }).postReply(this.replyState.parentAskId, textForSheet, type, receiver, authUserName, this.replyState.fileObjs);
  },

  renderPagination: function() { 
      const container = document.getElementById('pagination-bar'); if(!container) return; 
      
      let current = parseInt(this.currentPage) || 1;
      const totalPages = Math.max(1, Math.ceil(this.filteredData.length / this.pageSize)); 
      
      let html = `<div class="flex gap-2 bg-white p-2 rounded-lg border border-slate-200 shadow-sm">
      <button onclick="window.MyTask.goToPage(${current - 1})" class="px-5 py-2 text-sm font-bold rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" ${current === 1 ? 'disabled' : ''}>Previous</button>`; 
      
      let startPage = Math.max(1, current - 4);
      let endPage = Math.min(totalPages, startPage + 9);
      if (endPage - startPage + 1 < 10) startPage = Math.max(1, endPage - 9);
      
      for (let i = startPage; i <= endPage; i++) {
          let isActive = (i === current);
          html += `<button onclick="window.MyTask.goToPage(${i})" class="px-4 py-2 text-sm font-bold rounded-md transition-colors ${isActive ? 'bg-blue-600 text-white shadow-md cursor-default' : 'bg-white text-slate-600 hover:bg-slate-50'}">${i}</button>`; 
      }
      
      html += `<button onclick="window.MyTask.goToPage(${current + 1})" class="px-5 py-2 text-sm font-bold rounded-md hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" ${current === totalPages ? 'disabled' : ''}>Next</button></div>`; 
      container.innerHTML = html; 
  },
  
  goToPage: function(pageNum) { 
      this.currentPage = parseInt(pageNum); 
      this.renderTable(); 
      this.renderPagination(); 
      window.scrollTo({ top: 0, behavior: 'smooth' }); 
  },

  markTaskInvalid: function(taskId) {
      if(!confirm("Are you sure you want to mark this task as INVALID? It will be permanently removed from your view.")) return;
      
      const btn = document.getElementById(`btn-invalid-${taskId}`);
      if(btn) { btn.innerText = "Processing..."; btn.disabled = true; }

      google.script.run
      .withSuccessHandler((res) => {
          if (res && res.success) {
              this.loadData(); 
          } else {
              alert("Error: " + (res ? res.message : "Server error"));
              if(btn) { btn.innerText = "🚫 Mark Invalid"; btn.disabled = false; }
          }
      })
      .withFailureHandler((err) => {
          alert("Script Error: " + err.message);
          if(btn) { btn.innerText = "🚫 Mark Invalid"; btn.disabled = false; }
      })
      .markTaskInvalid(taskId);
  },

  handleFileSelect: function(input, taskId) { 
      if (!this.filesStore[taskId]) this.filesStore[taskId] = []; 
      const newFiles = Array.from(input.files); 
      if (this.filesStore[taskId].length + newFiles.length > 10) { 
          alert("Maximum 10 files allowed!"); return; 
      } 
      this.filesStore[taskId].push(...newFiles); 
      this.renderFileList(taskId); 
      this.validateInputs(taskId); 
      input.value = ""; 
  },

  renderFileList: function(taskId) { const container = document.getElementById(`file-list-${taskId}`); if (!container) return; let html = ''; (this.filesStore[taskId] || []).forEach((file, index) => { html += `<div class="file-chip bg-white shadow-sm"><span class="truncate max-w-[120px] font-bold">${file.name}</span><button type="button" onclick="window.MyTask.removeFile('${taskId}', ${index})" class="text-red-500 font-bold hover:bg-red-50 rounded px-1">×</button></div>`; }); container.innerHTML = html; },
  removeFile: function(taskId, index) { this.filesStore[taskId].splice(index, 1); this.renderFileList(taskId); this.validateInputs(taskId); },
  saveRemark: function(taskId, val) { this.remarksStore[taskId] = val; this.validateInputs(taskId); },
  
  validateInputs: function(taskId) { 
      const remInput = document.getElementById(`rem-${taskId}`); const btnComplete = document.getElementById(`btn-complete-${taskId}`); const btnReopen = document.getElementById(`btn-reopen-${taskId}`); const btnDone = document.getElementById(`btn-done-${taskId}`); const lockMsg = document.getElementById(`lock-msg-${taskId}`); const hasRemarks = remInput && remInput.value.trim().length > 0; 
      const enableBtn = (btn, hoverClass) => { if(!btn) return; btn.disabled = false; btn.classList.remove('opacity-50', 'cursor-not-allowed'); if(hoverClass) btn.classList.add(hoverClass); btn.classList.add('shadow-md'); }; 
      const disableBtn = (btn) => { if(!btn) return; btn.disabled = true; btn.classList.add('opacity-50', 'cursor-not-allowed'); btn.classList.remove('shadow-md'); }; 
      
      if (hasRemarks) { 
          if(btnComplete) enableBtn(btnComplete, 'hover:bg-green-700'); if(btnReopen) enableBtn(btnReopen, 'hover:bg-yellow-500'); if(btnDone) enableBtn(btnDone, 'hover:bg-blue-700'); 
          if(lockMsg) { lockMsg.innerHTML = '✅ Ready to submit'; lockMsg.className = "text-xs text-green-600 font-bold mt-1 text-center bg-green-50 py-2 rounded"; } 
      } else { 
          if(btnComplete) disableBtn(btnComplete); if(btnReopen) disableBtn(btnReopen); if(btnDone) disableBtn(btnDone); 
          if(lockMsg) { lockMsg.innerHTML = '🔒 Fill remarks to enable buttons'; lockMsg.className = "text-xs text-red-500 font-bold mt-1 text-center bg-red-50 py-2 rounded"; } 
      } 
  },
  
  updateStatus: function(taskId, newStatus) { 
      const remInput = document.getElementById(`rem-${taskId}`); const actualRemarks = remInput ? remInput.value.trim() : ''; const storedFiles = this.filesStore[taskId] || []; 
      if (!actualRemarks) { alert("Please fill remarks first."); return; } 
      if (newStatus === 'Complete') { window.MyTask.submitData(taskId, 'Complete', actualRemarks, storedFiles, window.MyTask.submitValidationData); } 
      else if (newStatus === 'Done') { window.MyTask.submitData(taskId, 'Done', actualRemarks, storedFiles, window.MyTask.callServerUpdate); } 
  },
  
  submitData: function(taskId, status, remarks, files, serverFunc) { 
      const btn = document.getElementById(status === 'Complete' ? `btn-complete-${taskId}` : `btn-done-${taskId}`); if(btn) { btn.innerText = "Processing..."; btn.disabled = true; } 
      const filesToUpload = []; let processedCount = 0; 
      if (files.length === 0) { serverFunc.call(this, taskId, status, remarks, []); } 
      else { files.forEach(file => { const reader = new FileReader(); reader.onload = function(e) { filesToUpload.push({ name: file.name, mimeType: file.type, data: e.target.result.split(',')[1] }); if (++processedCount === files.length) { serverFunc.call(window.MyTask, taskId, status, remarks, filesToUpload); } }; reader.readAsDataURL(file); }); } 
  },
  
  submitValidationData: function(taskId, decision, remarks, files) { 
      google.script.run.withSuccessHandler((res) => { 
        if (res && res.success) { 
          delete this.filesStore[taskId]; delete this.remarksStore[taskId]; 
          
          if (decision === 'Re-Open') {
              this.loadData();
          } else {
              const task = this.data.find(t => String(t.id) === String(taskId));
              if (task) {
                  if (decision === 'Complete' || decision === 'Completed') {
                      task.status = 'Complete'; task.validationStatus = 'Complete';
                      if (res.newRemarks) task.validatorRemarks = res.newRemarks;
                  }
              }
              this.applyFilters(); 
          }
        } else { alert("Error: " + (res ? res.message : "Server error")); this.loadData(); } 
      }).validateTask(taskId, decision, remarks, files); 
  },
  
  callServerUpdate: function(taskId, newStatus, remarks, files) { 
    google.script.run.withSuccessHandler((res) => { 
      if (res && res.success) { 
        delete this.filesStore[taskId]; delete this.remarksStore[taskId]; 

        const task = this.data.find(t => String(t.id) === String(taskId));
        if (task) {
          task.status = newStatus;
          if (newStatus === 'Done') task.validationStatus = 'To be Validated';
          if (res.newRemarks) task.doerRemarks = res.newRemarks;
          if (res.newAttachments) task.doerAttachments = res.newAttachments;
        }
        this.applyFilters(); 
      } else { alert("Error: " + (res ? res.message : "Server error")); this.loadData(); } 
    }).updateTaskStatus(taskId, newStatus, remarks, files); 
  },
  
  handleError: function(msg) { document.getElementById('my-task-list').innerHTML = `<div class="p-12 text-center text-red-500 font-bold border border-red-200 bg-red-50 rounded-lg">${msg}</div>`; },
  
  openReopenModal: function(taskId) { 
    this.reopenTaskId = taskId; const remInput = document.getElementById(`rem-${taskId}`); this.reopenRemarks = remInput ? remInput.value.trim() : ''; 
    const now = new Date(); const pad = (n) => n.toString().padStart(2, '0'); 
    document.getElementById('ro-start').value = `${pad(now.getDate())}-${pad(now.getMonth()+1)}-${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`; 
    document.getElementById('ro-lead').value = ''; document.getElementById('ro-end').value = 'Waiting for input...'; 
    document.getElementById('reopenModal').classList.remove('hidden'); document.body.style.overflow = 'hidden'; 
  },
  
  calculateExpectedEnd: function () { 
      const lead = document.getElementById('ro-lead').value.trim(); const endInp = document.getElementById('ro-end'); 
      if (!/^\d{1,3}:\d{1,2}(:\d{1,2})?$/.test(lead)) { endInp.value = 'Invalid Time Format'; return; } 
      const parts = lead.split(':').map(Number); const minutes = (parts[0] * 60) + parts[1] + (parts[2] || 0)/60; 
      endInp.value = "Calculating..."; google.script.run.withSuccessHandler((endTime) => { endInp.value = endTime; }).previewReopenEnd(this.reopenTaskId, minutes); 
  },
  
  confirmReopen: function() { 
      const lead = document.getElementById('ro-lead').value.trim(); 
      if (!/^\d{3}:[0-5]\d:[0-5]\d$/.test(lead)) { 
          alert("Strict Format Required: Lead time must be exactly in HHH:MM:SS format (e.g., 005:30:00)."); 
          const leadInput = document.getElementById('ro-lead'); leadInput.value = ''; leadInput.focus(); 
          return;                   
      } 
      const parts = lead.split(':').map(Number); 
      const minutes = (parts[0] * 60) + parts[1] + (parts[2] || 0)/60; 
      this.closeReopenModal(); 
      const btn = document.getElementById(`btn-reopen-${this.reopenTaskId}`); 
      if(btn) { btn.innerText = "Processing..."; btn.disabled = true; }

      google.script.run.withSuccessHandler((res) => { 
          if (res && res.success) { this.loadData(); } 
          else { alert("Error: " + (res ? res.message : "Server error")); this.loadData(); }
      }).validateTask(this.reopenTaskId, "Re-Open", this.reopenRemarks || "Reopened", [], minutes); 
  },
  closeReopenModal: function() { document.getElementById('reopenModal').classList.add('hidden'); document.body.style.overflow = ''; },

  openEditTimeModal: function(taskId, currentLead, startStr) {
      this.editTimeTaskId = taskId;
      this.editTimeStartStr = startStr;
      document.getElementById('et-start').value = startStr;
      document.getElementById('et-lead').value = currentLead;
      document.getElementById('et-end').value = 'Calculating...';
      document.getElementById('editTimeModal').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      this.calculateEditExpectedEnd();
  },

  calculateEditExpectedEnd: function() {
      const lead = document.getElementById('et-lead').value.trim();
      const endInp = document.getElementById('et-end');
      if (!/^\d{1,3}:\d{1,2}(:\d{1,2})?$/.test(lead)) { endInp.value = 'Invalid Time Format'; return; }
      const parts = lead.split(':').map(Number);
      const minutes = (parts[0] * 60) + parts[1] + (parts[2] || 0)/60;
      endInp.value = "Calculating...";

      google.script.run.withSuccessHandler((endTime) => { endInp.value = endTime; }).previewEditTimeEnd(this.editTimeTaskId, minutes);
  },

  confirmEditTime: function() {
      const lead = document.getElementById('et-lead').value.trim();
      if (!/^\d{3}:[0-5]\d:[0-5]\d$/.test(lead)) {
          alert("Strict Format Required: Lead time must be exactly in HHH:MM:SS format (e.g., 005:30:00).");
          const leadInput = document.getElementById('et-lead'); leadInput.value = ''; leadInput.focus();
          return;
      }
      this.closeEditTimeModal();
      
      const container = document.getElementById('my-task-list');
      if(container) container.innerHTML = `<div class="p-16 text-center text-blue-500 font-medium text-lg animate-pulse"><i class="fas fa-circle-notch fa-spin mr-2"></i>Updating Lead Time...</div>`;

      google.script.run.withSuccessHandler((res) => {
          if(res && res.success) { this.loadData(); } 
          else { alert("Error: " + (res ? res.message : "Server error")); this.loadData(); }
      }).updateTaskTime(this.editTimeTaskId, lead);
  },
  
  closeEditTimeModal: function() { document.getElementById('editTimeModal').classList.add('hidden'); document.body.style.overflow = ''; },

  toggleAudio: function(btn, rawUrl) { if(btn.innerText.includes("Listen")) { btn.innerText = "⏹ Stop"; const id = "aud-" + Math.random().toString(36).substr(2, 5); btn.insertAdjacentHTML('afterend', `<audio id="${id}" src="${rawUrl}" autoplay onended="this.previousElementSibling.innerText='🔊 Listen Audio';this.remove()"></audio>`); } else { btn.innerText = "🔊 Listen Audio"; if(btn.nextElementSibling) btn.nextElementSibling.remove(); } }
};
document.addEventListener('click', function () { window.MyTask.closeAllDropdowns(); });
</script>