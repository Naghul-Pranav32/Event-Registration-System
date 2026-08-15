document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements - Tab 1 (Registrations)
  const regForm = document.getElementById('registration-form');
  const regIdInput = document.getElementById('registration-id');
  const nameInput = document.getElementById('participant-name');
  const emailInput = document.getElementById('participant-email');
  const contactInput = document.getElementById('contact-number');
  const ticketInput = document.getElementById('ticket-type');
  const regEventSelect = document.getElementById('registration-event-select');
  
  const regFormTitleText = document.getElementById('form-title-text');
  const regSubmitBtnText = document.getElementById('btn-submit-text');
  const regCancelBtn = document.getElementById('btn-cancel');
  
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  const filterTicketType = document.getElementById('filter-ticket-type');
  const btnExport = document.getElementById('btn-export');
  const tableBody = document.getElementById('table-body');
  
  const eventMetaFeedback = document.getElementById('event-meta-feedback');
  const metaFbDate = document.getElementById('meta-fb-date');
  const metaFbLocation = document.getElementById('meta-fb-location');
  
  const sortParticipantHeader = document.getElementById('sort-participant');
  const sortEventDateHeader = document.getElementById('sort-event-date');

  // DOM Elements - Tab 2 (Events)
  const evtForm = document.getElementById('event-form');
  const evtIdInput = document.getElementById('event-id');
  const evtTitleInput = document.getElementById('event-title-field');
  const evtDateInput = document.getElementById('event-date-field');
  const evtLocationInput = document.getElementById('event-location-field');
  const evtCapacityInput = document.getElementById('event-capacity-field');
  const evtStatusInput = document.getElementById('event-status-field');
  const evtDescInput = document.getElementById('event-description-field');
  
  const evtFormTitleText = document.getElementById('event-form-title-text');
  const evtSubmitBtnText = document.getElementById('btn-event-submit-text');
  const evtCancelBtn = document.getElementById('btn-event-cancel');
  const eventsGridContainer = document.getElementById('events-grid-container');

  // Tab Elements
  const tabRegistrationsBtn = document.getElementById('tab-registrations');
  const tabEventsBtn = document.getElementById('tab-events');
  const panelRegistrations = document.getElementById('panel-registrations');
  const panelEvents = document.getElementById('panel-events');

  // Analytics Elements
  const ticketDistBar = document.getElementById('ticket-distribution-bar');
  const ticketDistLegend = document.getElementById('ticket-distribution-legend');

  // Stats Counters & Cards
  const statTotal = document.getElementById('stat-total');
  const statEvents = document.getElementById('stat-events');
  const statToday = document.getElementById('stat-today');
  const cardTotal = document.getElementById('card-total-registrations');
  const cardToday = document.getElementById('card-registrations-today');
  
  // Custom Modal Elements
  const confirmModal = document.getElementById('confirm-modal');
  const deleteParticipantName = document.getElementById('delete-participant-name');
  const deleteEventName = document.getElementById('delete-event-name');
  const modalCancelBtn = document.getElementById('modal-cancel-btn');
  const modalConfirmBtn = document.getElementById('modal-confirm-btn');
  const modalTitle = document.getElementById('modal-title');
  const modalBodyParagraph = confirmModal.querySelector('.modal-body p');
  
  // Toast Elements
  const toastContainer = document.getElementById('toast-container');
  
  // Theme Switching
  const themeButtons = document.querySelectorAll('[data-theme-option]');
  const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

  // Application State
  let deleteTargetId = null;
  let deleteTargetType = 'registration'; // 'registration' or 'event'
  let searchTimeout = null;
  let isEditingRegistration = false;
  let isEditingEvent = false;
  
  // Filters and Data Cache
  let activeFilter = 'all'; // 'all' or 'today'
  let cachedRegistrations = []; 
  let cachedEvents = [];
  let sortColumn = null; // 'participant' or 'event-date'
  let sortDirection = 'asc'; // 'asc' or 'desc'

  // Initialize App
  init();

  function init() {
    initializeTheme();
    fetchRegistrations();
    fetchEvents();
    fetchStats();
    setupEventListeners();
    
    cardTotal.classList.add('filter-active');
  }

  // ==========================================================================
  // THEME MANAGEMENT
  // ==========================================================================
  function initializeTheme() {
    const savedTheme = localStorage.getItem('event-overseer-theme') || 'system';
    applyThemeMode(savedTheme);
  }

  function setThemeMode(mode) {
    localStorage.setItem('event-overseer-theme', mode);
    applyThemeMode(mode);
  }

  function applyThemeMode(mode) {
    const selectedMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system';
    const resolvedTheme = selectedMode === 'system'
      ? (systemThemeQuery.matches ? 'dark' : 'light')
      : selectedMode;

    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.themeMode = selectedMode;

    themeButtons.forEach(button => {
      const isActive = button.dataset.themeOption === selectedMode;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
  }

  // ==========================================================================
  // EVENT LISTENERS
  // ==========================================================================
  function setupEventListeners() {
    // Theme Click listeners
    themeButtons.forEach(button => {
      button.addEventListener('click', () => {
        setThemeMode(button.dataset.themeOption);
      });
    });

    systemThemeQuery.addEventListener('change', () => {
      const selectedTheme = localStorage.getItem('event-overseer-theme') || 'system';
      if (selectedTheme === 'system') {
        applyThemeMode('system');
      }
    });

    // Tab switcher listeners
    tabRegistrationsBtn.addEventListener('click', () => switchTab('registrations'));
    tabEventsBtn.addEventListener('click', () => switchTab('events'));

    // Tab 1: Registration Form Submission & Cancel
    regForm.addEventListener('submit', handleRegistrationSubmit);
    regCancelBtn.addEventListener('click', exitRegistrationEditMode);

    // Tab 1: Dropdown Event Selector details auto-feedback
    regEventSelect.addEventListener('change', () => {
      const selectedEventId = parseInt(regEventSelect.value, 10);
      const selectedEvent = cachedEvents.find(e => e.id === selectedEventId);
      
      if (selectedEvent) {
        let formattedDate = selectedEvent.event_date;
        try {
          const dateObj = new Date(selectedEvent.event_date);
          if (!isNaN(dateObj)) {
            formattedDate = dateObj.toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            });
          }
        } catch (e) {}

        metaFbDate.textContent = formattedDate;
        metaFbLocation.textContent = selectedEvent.event_location;
        eventMetaFeedback.style.display = 'flex';
        validateInput(regEventSelect);
      } else {
        eventMetaFeedback.style.display = 'none';
      }
    });

    // Tab 1: Search, Filter & Export listeners
    searchInput.addEventListener('input', () => {
      if (searchInput.value.trim() !== '') {
        clearSearchBtn.style.display = 'block';
      } else {
        clearSearchBtn.style.display = 'none';
      }

      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        fetchRegistrations(searchInput.value.trim());
      }, 300);
    });

    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearSearchBtn.style.display = 'none';
      fetchRegistrations();
      searchInput.focus();
    });

    filterTicketType.addEventListener('change', () => {
      applyClientFilters();
    });

    btnExport.addEventListener('click', () => {
      showToast('Export Initiated', 'Downloading registration records...', 'success');
      window.location.href = '/api/registrations/export';
    });

    // Tab 1: Click metrics filtering
    cardTotal.addEventListener('click', () => {
      if (activeFilter !== 'all') {
        activeFilter = 'all';
        cardToday.classList.remove('filter-active');
        cardTotal.classList.add('filter-active');
        applyClientFilters();
        showToast('Filter Applied', 'Showing all registrations.', 'success');
      }
    });

    cardToday.addEventListener('click', () => {
      if (activeFilter !== 'today') {
        activeFilter = 'today';
        cardTotal.classList.remove('filter-active');
        cardToday.classList.add('filter-active');
        applyClientFilters();
        showToast('Filter Applied', 'Showing registrations entered today.', 'success');
      }
    });

    // Tab 1: Column Sorting
    sortParticipantHeader.addEventListener('click', () => handleSort('participant'));
    sortEventDateHeader.addEventListener('click', () => handleSort('event-date'));

    // Tab 2: Event Form Submission & Cancel
    evtForm.addEventListener('submit', handleEventSubmit);
    evtCancelBtn.addEventListener('click', exitEventEditMode);

    // Modal Confirmation Action Buttons
    modalCancelBtn.addEventListener('click', closeDeleteModal);
    modalConfirmBtn.addEventListener('click', executeDeleteAction);
    
    // Key bindings and overlay clicks for Modal
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !confirmModal.classList.contains('hidden')) {
        closeDeleteModal();
      }
    });

    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) {
        closeDeleteModal();
      }
    });

    // Real-time Input validation bindings (Tab 1)
    [nameInput, emailInput, contactInput, ticketInput, regEventSelect].forEach(input => {
      input.addEventListener('blur', () => validateInput(input));
      input.addEventListener('input', () => {
        const group = input.closest('.form-group');
        if (group && group.classList.contains('invalid')) {
          validateInput(input);
        }
      });
    });

    // Real-time Input validation bindings (Tab 2)
    [evtTitleInput, evtDateInput, evtLocationInput, evtCapacityInput, evtStatusInput].forEach(input => {
      input.addEventListener('blur', () => validateInput(input));
      input.addEventListener('input', () => {
        const group = input.closest('.form-group');
        if (group && group.classList.contains('invalid')) {
          validateInput(input);
        }
      });
    });
  }

  // ==========================================================================
  // TAB CONTROLLER
  // ==========================================================================
  function switchTab(tab) {
    if (tab === 'registrations') {
      tabEventsBtn.classList.remove('active');
      panelEvents.classList.remove('active');
      
      tabRegistrationsBtn.classList.add('active');
      panelRegistrations.classList.add('active');
      fetchRegistrations();
      fetchStats();
    } else if (tab === 'events') {
      tabRegistrationsBtn.classList.remove('active');
      panelRegistrations.classList.remove('active');
      
      tabEventsBtn.classList.add('active');
      panelEvents.classList.add('active');
      fetchEvents();
      fetchStats();
    }
  }

  // ==========================================================================
  // API CALLS: REGISTRATIONS CRUD
  // ==========================================================================
  async function fetchRegistrations(searchQuery = '') {
    showTableLoading();
    try {
      const url = searchQuery 
        ? `/api/registrations?search=${encodeURIComponent(searchQuery)}`
        : '/api/registrations';
      
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to retrieve records.');
      
      const data = await response.json();
      cachedRegistrations = data;
      applyClientFilters();
      renderTicketAllocation();
    } catch (error) {
      console.error(error);
      showToast('Database Fetch Error', error.message || 'Could not retrieve registrations.', 'error');
      tableBody.innerHTML = `
        <tr class="table-placeholder">
          <td colspan="5">
            <div class="empty-state">
              <i class="fa-solid fa-triangle-exclamation" style="color: var(--error)"></i>
              <p>Unable to connect to database</p>
              <span>Verify that server.js is running and try again.</span>
            </div>
          </td>
        </tr>
      `;
    }
  }

  async function handleRegistrationSubmit(e) {
    e.preventDefault();
    
    // Validate inputs
    let isValid = true;
    [nameInput, emailInput, contactInput, ticketInput, regEventSelect].forEach(input => {
      if (!validateInput(input)) isValid = false;
    });

    if (!isValid) {
      showToast('Validation Error', 'Please check and complete all highlighted fields.', 'warning');
      return;
    }

    const selectedEventId = parseInt(regEventSelect.value, 10);
    const selectedEvent = cachedEvents.find(evt => evt.id === selectedEventId);
    if (!selectedEvent) {
      showToast('Validation Error', 'Invalid event selection.', 'warning');
      return;
    }

    const payload = {
      participant_name: nameInput.value,
      participant_email: emailInput.value,
      contact_number: contactInput.value,
      ticket_type: ticketInput.value,
      event_name: selectedEvent.event_name,
      event_date: selectedEvent.event_date,
      event_location: selectedEvent.event_location,
      event_capacity: selectedEvent.event_capacity
    };

    const isEdit = isEditingRegistration && regIdInput.value;
    const url = isEdit ? `/api/registrations/${regIdInput.value}` : '/api/registrations';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      setSubmitButtonLoading(true, 'registration');
      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || 'Server error occurred.');
      }

      showToast(
        isEdit ? 'SQL Update Completed' : 'SQL Insert Completed',
        isEdit 
          ? `Updated registration record for ${result.participant_name}.` 
          : `Registered ${result.participant_name} for "${result.event_name}".`,
        'success'
      );

      regForm.reset();
      eventMetaFeedback.style.display = 'none';
      exitRegistrationEditMode();
      fetchRegistrations(searchInput.value.trim());
      fetchStats();
      
    } catch (error) {
      console.error(error);
      showToast('Database Refusal', error.message || 'Operation failed.', 'error');
    } finally {
      setSubmitButtonLoading(false, 'registration');
    }
  }

  function requestDeleteRegistration(id, participant, event) {
    deleteTargetId = id;
    deleteTargetType = 'registration';
    
    modalTitle.textContent = 'Delete SQL Record?';
    modalBodyParagraph.innerHTML = `Are you sure you want to permanently remove <strong>${escapeHTML(participant)}</strong>'s registration for <strong>${escapeHTML(event)}</strong>? This action will execute a permanent SQL DELETE query and cannot be undone.`;
    
    confirmModal.classList.remove('hidden');
    modalConfirmBtn.focus();
  }

  // ==========================================================================
  // API CALLS: EVENTS CRUD
  // ==========================================================================
  async function fetchEvents() {
    showEventsLoading();
    try {
      const response = await fetch('/api/events');
      if (!response.ok) throw new Error('Failed to retrieve events.');

      const data = await response.json();
      cachedEvents = data;
      
      // Update registration form selection dropdown
      populateRegistrationEventsDropdown(data);
      
      // Update Tab 2 grid cards
      renderEventsGrid(data);
    } catch (error) {
      console.error(error);
      eventsGridContainer.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-triangle-exclamation" style="color: var(--error)"></i>
          <p>Unable to load events</p>
          <span>Verify that the server is running and try again.</span>
        </div>
      `;
    }
  }

  function populateRegistrationEventsDropdown(events) {
    const selectedVal = regEventSelect.value;
    
    // Clear previous items (except first placeholder)
    regEventSelect.innerHTML = '<option value="" disabled selected hidden></option>';
    
    // Add open events, or the currently selected event (even if closed) to support edits
    events.forEach(evt => {
      if (evt.event_status === 'open' || String(evt.id) === selectedVal) {
        const opt = document.createElement('option');
        opt.value = evt.id;
        opt.textContent = `${evt.event_name} (${evt.registered_count}/${evt.event_capacity})`;
        regEventSelect.appendChild(opt);
      }
    });

    // Re-restore selected value
    if (selectedVal) {
      regEventSelect.value = selectedVal;
    }
  }

  async function handleEventSubmit(e) {
    e.preventDefault();

    // Validate inputs
    let isValid = true;
    [evtTitleInput, evtDateInput, evtLocationInput, evtCapacityInput, evtStatusInput].forEach(input => {
      if (!validateInput(input)) isValid = false;
    });

    if (!isValid) {
      showToast('Validation Error', 'Please complete all highlighted fields.', 'warning');
      return;
    }

    const payload = {
      title: evtTitleInput.value,
      date: evtDateInput.value,
      location: evtLocationInput.value,
      capacity: parseInt(evtCapacityInput.value, 10),
      status: evtStatusInput.value,
      description: evtDescInput.value
    };

    const isEdit = isEditingEvent && evtIdInput.value;
    const url = isEdit ? `/api/events/${evtIdInput.value}` : '/api/events';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      setSubmitButtonLoading(true, 'event');
      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Server error occurred.');
      }

      showToast(
        isEdit ? 'SQL Update Completed' : 'SQL Insert Completed',
        isEdit 
          ? `Updated event details for "${result.event_name}".` 
          : `Created new event "${result.event_name}".`,
        'success'
      );

      evtForm.reset();
      exitEventEditMode();
      fetchEvents();
      fetchStats();

    } catch (error) {
      console.error(error);
      showToast('Database Refusal', error.message || 'Operation failed.', 'error');
    } finally {
      setSubmitButtonLoading(false, 'event');
    }
  }

  function requestDeleteEvent(id, title) {
    deleteTargetId = id;
    deleteTargetType = 'event';

    modalTitle.textContent = 'Delete Event & Signups?';
    modalBodyParagraph.innerHTML = `Are you sure you want to permanently remove the event <strong>"${escapeHTML(title)}"</strong>? <br><br><span style="color:var(--error); font-weight:600;"><i class="fa-solid fa-triangle-exclamation"></i> Warning:</span> This will execute a cascading SQL DELETE and instantly remove <strong>ALL participant registrations</strong> booked for this event.`;

    confirmModal.classList.remove('hidden');
    modalConfirmBtn.focus();
  }

  // ==========================================================================
  // SHARED MODAL DELETE EXECUTIONER
  // ==========================================================================
  async function executeDeleteAction() {
    if (!deleteTargetId) return;

    const isReg = deleteTargetType === 'registration';
    const url = isReg ? `/api/registrations/${deleteTargetId}` : `/api/events/${deleteTargetId}`;

    try {
      modalConfirmBtn.disabled = true;
      modalConfirmBtn.textContent = 'Deleting...';

      const response = await fetch(url, { method: 'DELETE' });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Deletion query failed.');
      }

      showToast('SQL Delete Completed', isReg ? 'Registration deleted.' : 'Event and bookings deleted.', 'success');
      closeDeleteModal();

      // Exit edit modes if we just deleted the records we were editing
      if (isReg && isEditingRegistration && regIdInput.value == deleteTargetId) {
        regForm.reset();
        exitRegistrationEditMode();
      }
      if (!isReg && isEditingEvent && evtIdInput.value == deleteTargetId) {
        evtForm.reset();
        exitEventEditMode();
      }

      if (isReg) {
        fetchRegistrations(searchInput.value.trim());
      } else {
        fetchEvents();
      }
      fetchStats();

    } catch (error) {
      console.error(error);
      showToast('SQL Execution Error', error.message || 'Could not complete deletion.', 'error');
    } finally {
      modalConfirmBtn.disabled = false;
      modalConfirmBtn.textContent = 'Confirm Delete';
    }
  }

  function closeDeleteModal() {
    confirmModal.classList.add('hidden');
    deleteTargetId = null;
  }

  // ==========================================================================
  // COLUMN SORTING
  // ==========================================================================
  function handleSort(column) {
    if (sortColumn === column) {
      // Toggle direction
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortColumn = column;
      sortDirection = 'asc';
    }

    // Update UI headers
    sortParticipantHeader.classList.remove('sort-asc', 'sort-desc');
    sortEventDateHeader.classList.remove('sort-asc', 'sort-desc');

    const header = column === 'participant' ? sortParticipantHeader : sortEventDateHeader;
    header.classList.add(sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');

    // Run sort logic
    sortCachedData();
  }

  function sortCachedData() {
    if (!sortColumn) return;

    cachedRegistrations.sort((a, b) => {
      let valA, valB;

      if (sortColumn === 'participant') {
        valA = a.participant_name.toLowerCase();
        valB = b.participant_name.toLowerCase();
      } else if (sortColumn === 'event-date') {
        valA = a.event_date;
        valB = b.event_date;
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    applyClientFilters();
  }

  function applyClientFilters() {
    let filtered = Array.isArray(cachedRegistrations) ? [...cachedRegistrations] : [];

    const ticketType = filterTicketType.value || '';
    if (ticketType && ticketType !== 'all') {
      filtered = filtered.filter(reg => reg.ticket_type === ticketType);
    }

    if (activeFilter === 'today') {
      const todayIso = new Date().toISOString().slice(0, 10);
      filtered = filtered.filter(reg => {
        if (!reg.created_at) return false;
        const created = new Date(reg.created_at + 'Z');
        if (Number.isNaN(created.getTime())) return false;
        return created.toISOString().slice(0, 10) === todayIso;
      });
    }

    renderTable(filtered);
  }

  // ==========================================================================
  // VIEW RENDERERS (DOM GENERATORS)
  // ==========================================================================

  // Dynamic ticket stacked distribution progress bar generator
  function renderTicketAllocation() {
    if (cachedRegistrations.length === 0) {
      ticketDistBar.innerHTML = `<div style="width: 100%; text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 0.5rem 0;">No active registrations in database.</div>`;
      ticketDistLegend.innerHTML = '';
      return;
    }

    let vipCount = 0;
    let studentCount = 0;
    let standardCount = 0;

    cachedRegistrations.forEach(reg => {
      if (reg.ticket_type === 'VIP') vipCount++;
      else if (reg.ticket_type === 'Student') studentCount++;
      else standardCount++;
    });

    const total = cachedRegistrations.length;
    const vipPct = Math.round((vipCount / total) * 100);
    const studentPct = Math.round((studentCount / total) * 100);
    const standardPct = 100 - vipPct - studentPct; // Balance sum exactly to 100%

    // Re-render HTML segments
    ticketDistBar.innerHTML = '';
    
    if (vipCount > 0) {
      const seg = document.createElement('div');
      seg.className = 'distribution-segment segment-vip';
      seg.style.width = `${vipPct}%`;
      seg.textContent = vipPct >= 10 ? `${vipPct}%` : '';
      seg.title = `VIP Tickets: ${vipCount} (${vipPct}%)`;
      ticketDistBar.appendChild(seg);
    }
    if (studentCount > 0) {
      const seg = document.createElement('div');
      seg.className = 'distribution-segment segment-student';
      seg.style.width = `${studentPct}%`;
      seg.textContent = studentPct >= 10 ? `${studentPct}%` : '';
      seg.title = `Student Tickets: ${studentCount} (${studentPct}%)`;
      ticketDistBar.appendChild(seg);
    }
    if (standardCount > 0) {
      const seg = document.createElement('div');
      seg.className = 'distribution-segment segment-standard';
      seg.style.width = `${standardPct}%`;
      seg.textContent = standardPct >= 10 ? `${standardPct}%` : '';
      seg.title = `Standard Tickets: ${standardCount} (${standardPct}%)`;
      ticketDistBar.appendChild(seg);
    }

    // Re-render legend tags
    ticketDistLegend.innerHTML = `
      <div class="legend-item"><span class="legend-dot legend-vip"></span> VIP: ${vipCount} (${vipPct}%)</div>
      <div class="legend-item"><span class="legend-dot legend-student"></span> Student: ${studentCount} (${studentPct}%)</div>
      <div class="legend-item"><span class="legend-dot legend-standard"></span> Standard: ${standardCount} (${standardPct}%)</div>
    `;
  }

  // UI Grid Renderer: Tab 2 Events Manager
  function renderEventsGrid(events) {
    if (events.length === 0) {
      eventsGridContainer.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-calendar-xmark"></i>
          <p>No events found</p>
          <span>Create an event in the sidebar form.</span>
        </div>
      `;
      return;
    }

    eventsGridContainer.innerHTML = '';

    events.forEach(event => {
      const registered = Number(event.registered_count) || 0;
      const capacity = Number(event.event_capacity) || 0;
      const fillPercent = Math.min(Math.round((registered / capacity) * 100), 100);
      const isFull = capacity > 0 && registered >= capacity;
      
      let formattedDate = event.event_date;
      try {
        const dateObj = new Date(event.event_date);
        if (!isNaN(dateObj)) {
          formattedDate = dateObj.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
        }
      } catch (e) {}

      // Resolve event status tag styling
      let statusText = 'Open';
      let statusClass = 'status-open';
      if (event.event_status === 'closed') {
        statusText = 'Closed';
        statusClass = 'status-closed';
      } else if (isFull) {
        statusText = 'Full';
        statusClass = 'status-closed';
      }

      // Resolve progress bar colors based on density
      let progressColorClass = 'progress-safe';
      if (fillPercent >= 90) {
        progressColorClass = 'progress-danger';
      } else if (fillPercent >= 65) {
        progressColorClass = 'progress-warning';
      }

      // Card element structure
      const card = document.createElement('article');
      card.className = 'event-card';

      // Filling fast bouncing warning
      let fillingFastHtml = '';
      if (fillPercent >= 85 && !isFull && event.event_status !== 'closed') {
        fillingFastHtml = `<span class="filling-fast-tag"><i class="fa-solid fa-fire"></i> Filling Fast!</span>`;
      }

      card.innerHTML = `
        ${fillingFastHtml}
        <div class="event-card-header">
          <h4 class="event-card-title">${escapeHTML(event.event_name)}</h4>
          <span class="event-card-status ${statusClass}">${statusText}</span>
        </div>
        <p class="event-card-desc">${escapeHTML(event.description || 'No event description provided.')}</p>
        <div class="event-card-meta">
          <span class="event-card-meta-item">
            <i class="fa-regular fa-calendar"></i>
            ${formattedDate}
          </span>
          <span class="event-card-meta-item">
            <i class="fa-solid fa-location-dot"></i>
            ${escapeHTML(event.event_location)}
          </span>
        </div>
        <div class="event-capacity-container">
          <div class="event-capacity-label">
            <span>Capacity Fill</span>
            <span>${registered} / ${capacity} (${fillPercent}%)</span>
          </div>
          <div class="capacity-progress-bg">
            <div class="capacity-progress-fill ${progressColorClass}" style="width: ${fillPercent}%"></div>
          </div>
        </div>
        <div class="event-card-actions">
          <button class="action-btn action-btn-edit" title="Edit Event details" aria-label="Edit Event">
            <i class="fa-solid fa-pencil"></i>
          </button>
          <button class="action-btn action-btn-delete" title="Delete Event and all registrations" aria-label="Delete Event">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </div>
      `;

      // Event Card Actions Bindings
      card.querySelector('.action-btn-edit').addEventListener('click', () => enterEventEditMode(event));
      card.querySelector('.action-btn-delete').addEventListener('click', () => {
        requestDeleteEvent(event.id, event.event_name);
      });

      eventsGridContainer.appendChild(card);
    });
  }

  // Registrations Table View Generator
  function renderTable(data) {
    if (data.length === 0) {
      let emptyMsg = 'No records found';
      let emptySub = 'Create a registration or adjust your search filters.';
      
      if (activeFilter === 'today') {
        emptyMsg = 'No registrations created today';
        emptySub = 'Click the "Total Registered" card or adjust filters to view all entries.';
      }
      
      tableBody.innerHTML = `
        <tr class="table-placeholder">
          <td colspan="5">
            <div class="empty-state">
              <i class="fa-solid fa-folder-open"></i>
              <p>${emptyMsg}</p>
              <span>${emptySub}</span>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = '';
    
    data.forEach(row => {
      const tr = document.createElement('tr');
      tr.id = `row-${row.id}`;

      let formattedDate = row.event_date;
      try {
        const dateObj = new Date(row.event_date);
        if (!isNaN(dateObj)) {
          formattedDate = dateObj.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
        }
      } catch (e) {}

      let createdTimeStr = '';
      if (row.created_at) {
        try {
          const createDate = new Date(row.created_at + 'Z'); // parse as UTC
          createdTimeStr = createDate.toLocaleDateString() + ' ' + createDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
        } catch (e) {}
      }

      let ticketClass = 'ticket-standard';
      if (row.ticket_type === 'VIP') ticketClass = 'ticket-vip';
      if (row.ticket_type === 'Student') ticketClass = 'ticket-student';

      tr.innerHTML = `
        <td>
          <div class="participant-cell">
            <span class="participant-name-txt">${escapeHTML(row.participant_name)}</span>
            <span class="participant-email-txt" title="Email: ${row.participant_email}">
              <i class="fa-regular fa-envelope" style="font-size:0.75rem; margin-right:2px; opacity:0.6;"></i>
              ${escapeHTML(row.participant_email)}
            </span>
            <span class="participant-date-badge" title="Timestamp">Registered: ${createdTimeStr || 'Just now'}</span>
          </div>
        </td>
        <td>
          <span class="phone-txt">
            <i class="fa-solid fa-phone-volume" style="margin-right: 0.35rem; opacity: 0.4; font-size: 0.75rem;"></i>
            ${escapeHTML(row.contact_number)}
          </span>
        </td>
        <td>
          <div class="event-cell-wrapper">
            <span class="event-title-txt">${escapeHTML(row.event_name)}</span>
            <div class="event-meta-info">
              <span class="event-meta-item">
                <i class="fa-regular fa-calendar-check"></i>
                ${formattedDate}
              </span>
              <span class="event-meta-item">
                <i class="fa-solid fa-location-dot"></i>
                ${escapeHTML(row.event_location)}
              </span>
            </div>
          </div>
        </td>
        <td>
          <span class="ticket-badge ${ticketClass}">${row.ticket_type}</span>
        </td>
        <td class="text-right">
          <div class="actions-cell">
            <button class="action-btn action-btn-edit" title="Edit SQL Record" aria-label="Edit Record">
              <i class="fa-solid fa-pencil"></i>
            </button>
            <button class="action-btn action-btn-delete" title="Delete SQL Record" aria-label="Delete Record">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      `;

      tr.querySelector('.action-btn-edit').addEventListener('click', () => enterRegistrationEditMode(row));
      tr.querySelector('.action-btn-delete').addEventListener('click', () => {
        requestDeleteRegistration(row.id, row.participant_name, row.event_name);
      });

      tableBody.appendChild(tr);
    });
  }

  // ==========================================================================
  // EDIT MODES TRANSITION FUNCTIONS
  // ==========================================================================
  function enterRegistrationEditMode(record) {
    isEditingRegistration = true;
    regIdInput.value = record.id;
    nameInput.value = record.participant_name;
    emailInput.value = record.participant_email;
    contactInput.value = record.contact_number;
    ticketInput.value = record.ticket_type;
    
    // Auto-select event details based on title
    const matchEvent = cachedEvents.find(e => e.event_name === record.event_name);
    if (matchEvent) {
      regEventSelect.value = matchEvent.id;
      // Trigger select change handler to draw read-only panels
      regEventSelect.dispatchEvent(new Event('change'));
    }

    [nameInput, emailInput, contactInput, ticketInput, regEventSelect].forEach(input => {
      input.dispatchEvent(new Event('input'));
      const group = input.closest('.form-group');
      if (group) group.classList.remove('invalid');
    });

    regFormTitleText.textContent = 'Edit Registration';
    regSubmitBtnText.textContent = 'Update Record';
    regCancelBtn.classList.remove('hidden');
    
    regForm.closest('.panel').scrollIntoView({ behavior: 'smooth' });
    nameInput.focus();
  }

  function exitRegistrationEditMode() {
    isEditingRegistration = false;
    regIdInput.value = '';
    regFormTitleText.textContent = 'Register Participant';
    regSubmitBtnText.textContent = 'Create Record';
    regCancelBtn.classList.add('hidden');
    eventMetaFeedback.style.display = 'none';
    regForm.reset();
    
    [nameInput, emailInput, contactInput, ticketInput, regEventSelect].forEach(input => {
      const group = input.closest('.form-group');
      if (group) group.classList.remove('invalid');
    });
  }

  function enterEventEditMode(event) {
    isEditingEvent = true;
    evtIdInput.value = event.id;
    evtTitleInput.value = event.event_name;
    evtDateInput.value = event.event_date;
    evtLocationInput.value = event.event_location;
    evtCapacityInput.value = event.event_capacity;
    evtStatusInput.value = event.event_status;
    evtDescInput.value = event.description || '';

    [evtTitleInput, evtDateInput, evtLocationInput, evtCapacityInput, evtStatusInput, evtDescInput].forEach(input => {
      input.dispatchEvent(new Event('input'));
      const group = input.closest('.form-group');
      if (group) group.classList.remove('invalid');
    });

    evtFormTitleText.textContent = 'Edit Event Details';
    evtSubmitBtnText.textContent = 'Update Event';
    evtCancelBtn.classList.remove('hidden');

    evtForm.closest('.panel').scrollIntoView({ behavior: 'smooth' });
    evtTitleInput.focus();
  }

  function exitEventEditMode() {
    isEditingEvent = false;
    evtIdInput.value = '';
    evtFormTitleText.textContent = 'Create Event';
    evtSubmitBtnText.textContent = 'Create Event';
    evtCancelBtn.classList.add('hidden');
    evtForm.reset();
    evtCapacityInput.value = '50';

    [evtTitleInput, evtDateInput, evtLocationInput, evtCapacityInput, evtStatusInput, evtDescInput].forEach(input => {
      const group = input.closest('.form-group');
      if (group) group.classList.remove('invalid');
    });
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================
  function showTableLoading() {
    tableBody.innerHTML = `
      <tr class="table-placeholder">
        <td colspan="5">
          <div class="loading-state">
            <i class="fa-solid fa-circle-notch fa-spin"></i>
            <p>Loading database records...</p>
          </div>
        </td>
      </tr>
    `;
  }

  function showEventsLoading() {
    eventsGridContainer.innerHTML = `
      <div class="loading-state">
        <i class="fa-solid fa-circle-notch fa-spin"></i>
        <p>Loading events...</p>
      </div>
    `;
  }

  function setSubmitButtonLoading(isLoading, type = 'registration') {
    const btn = type === 'registration' ? document.getElementById('btn-submit') : document.getElementById('btn-event-submit');
    const txt = type === 'registration' ? regSubmitBtnText : evtSubmitBtnText;
    const icon = btn.querySelector('i');
    
    const isEdit = type === 'registration' ? isEditingRegistration : isEditingEvent;
    
    if (isLoading) {
      btn.disabled = true;
      txt.textContent = isEdit ? 'Updating...' : 'Creating...';
      icon.className = 'fa-solid fa-circle-notch fa-spin btn-icon';
    } else {
      btn.disabled = false;
      txt.textContent = isEdit 
        ? (type === 'registration' ? 'Update Record' : 'Update Event') 
        : (type === 'registration' ? 'Create Record' : 'Create Event');
      icon.className = 'fa-solid fa-database btn-icon';
    }
  }

  function validateInput(input) {
    const value = input.value.trim();
    const group = input.closest('.form-group');
    if (!group) return true;
    
    let isValid = true;

    if (value === '') {
      isValid = false;
    } else if (input.id === 'contact-number') {
      const digitsOnly = value.replace(/\D/g, '');
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        isValid = false;
      }
    } else if (input.id === 'participant-email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(value)) {
        isValid = false;
      }
    } else if (input.id === 'event-capacity-field') {
      const capVal = parseInt(value, 10);
      if (isNaN(capVal) || capVal < 1 || capVal > 10000) {
        isValid = false;
      }
    }

    if (isValid) {
      group.classList.remove('invalid');
    } else {
      group.classList.add('invalid');
    }

    return isValid;
  }

  function animateCounter(element, target) {
    let start = parseInt(element.textContent) || 0;
    if (start === target) return;
    
    const duration = 600;
    const startTime = performance.now();

    function updateCounter(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      const current = Math.floor(start + easeProgress * (target - start));
      
      element.textContent = current;

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        element.textContent = target;
      }
    }
    requestAnimationFrame(updateCounter);
  }

  async function fetchStats() {
    try {
      const response = await fetch('/api/stats');
      if (!response.ok) throw new Error();
      const stats = await response.json();
      
      animateCounter(statTotal, stats.total);
      animateCounter(statEvents, stats.events);
      animateCounter(statToday, stats.today);
    } catch (error) {
      console.error('Failed to load stats');
    }
  }

  function showToast(title, message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-solid fa-circle-check';
    if (type === 'error') iconClass = 'fa-solid fa-circle-xmark';
    if (type === 'warning') iconClass = 'fa-solid fa-circle-exclamation';

    const icon = document.createElement('i');
    icon.className = `${iconClass} toast-icon`;

    const content = document.createElement('div');
    content.className = 'toast-content';

    const toastTitle = document.createElement('div');
    toastTitle.className = 'toast-title';
    toastTitle.textContent = title;

    const toastMessage = document.createElement('div');
    toastMessage.className = 'toast-message';
    toastMessage.textContent = message;

    const closeButton = document.createElement('button');
    closeButton.className = 'toast-close';
    closeButton.setAttribute('aria-label', 'Close Notification');

    const closeIcon = document.createElement('i');
    closeIcon.className = 'fa-solid fa-xmark';

    content.append(toastTitle, toastMessage);
    closeButton.appendChild(closeIcon);
    toast.append(icon, content, closeButton);

    closeButton.addEventListener('click', () => removeToast(toast));

    toastContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        removeToast(toast);
      }
    }, 4500);
  }

  function removeToast(toast) {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', (e) => {
      if (e.animationName === 'fade-out' && toast.parentNode) {
        toast.remove();
      }
    });
  }

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
