// For the live app, change these two and host_permissions in manifest.json
const API_URL = 'http://localhost:8000';
const DASHBOARD_URL = 'http://localhost:3000';

document.addEventListener('DOMContentLoaded', () => {
  // Get all our UI elements
  const loginForm = document.getElementById('login-form');
  const trackerUI = document.getElementById('tracker-ui');
  const messageEl = document.getElementById('message');
  
  // Login form elements
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const codeInput = document.getElementById('code');
  const loginButton = document.getElementById('loginButton');
  
  // Tracker UI elements
  const trackButton = document.getElementById('trackButton');
  const logoutButton = document.getElementById('logoutButton');
  const dashboardButton = document.getElementById('dashboardButton');

  // We'll store the current URL here
  let currentUrl = '';

  // --- Main Function: Check login status ---
  function checkLoginStatus() {
    chrome.storage.local.get(['token'], (result) => {
      if (result.token) {
        // We have a token! Show the main tracker UI
        showTrackerUI();
      } else {
        // No token. Show the login form
        showLoginForm();
      }
    });
  }

  // --- UI Toggles ---
  function showLoginForm() {
    trackerUI.style.display = 'none';
    loginForm.style.display = 'block';
  }

  function showTrackerUI() {
    loginForm.style.display = 'none';
    trackerUI.style.display = 'block';
    
    // Check if this page is already tracked.
    checkIfPageIsTracked();
  }

  // --- Checks if the current tab's URL is already tracked ---
  async function checkIfPageIsTracked() {
    messageEl.textContent = 'Checking page status...';
    trackButton.disabled = true;

    // 1. Get current tab URL
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const tab = tabs[0];
      if (!tab.url || !tab.url.startsWith('http')) {
        messageEl.textContent = 'This page cannot be tracked.';
        return;
      }
      currentUrl = tab.url; // Store it

      // 2. Get saved token
      chrome.storage.local.get(['token'], async (result) => {
        if (!result.token) {
          showLoginForm(); // Should not happen, but good check
          return;
        }

        // 3. Call our backend endpoint
        try {
          const response = await fetch(`${API_URL}/api/pages/by-url?url=${encodeURIComponent(currentUrl)}`, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${result.token}` }
          });

          if (response.status === 401) {
            handleLogout();
          } else if (response.status === 404) {
            // 404 means "Not Found" -> GOOD! We can track it.
            messageEl.textContent = 'Ready to track this page.';
            trackButton.textContent = 'Track This Page';
            trackButton.disabled = false;
          } else if (response.ok) {
            // 200 means "OK" -> It's already tracked.
            messageEl.textContent = 'This page is already being tracked.';
            trackButton.textContent = 'Already Tracked';
            trackButton.disabled = true;
          } else {
            // Other error
            const data = await response.json();
            throw new Error(data.detail || 'Could not check page status.');
          }
        } catch (error) {
          messageEl.textContent = `Error: ${error.message}`;
        }
      });
    });
  }

  // --- Event Listeners ---
  loginButton.addEventListener('click', handleLogin);
  logoutButton.addEventListener('click', handleLogout);
  trackButton.addEventListener('click', handleTrackPage);
  dashboardButton.addEventListener('click', handleGoToDashboard);

  // --- Logic Functions ---

  async function handleLogin() {
    const email = emailInput.value;
    const password = passwordInput.value;
    const code = codeInput.value.trim();
    const waitingForCode = codeInput.style.display !== 'none';
    if (!email || !password || (waitingForCode && !code)) return;

    try {
      const { mfa_session_token } = await chrome.storage.local.get(['mfa_session_token']);
      const response = await fetch(`${API_URL}/api/auth/${waitingForCode ? 'verify-mfa' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(waitingForCode
          ? { email, mfa_code: code, remember_for_day: true }
          : { email, password, mfa_session_token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Login failed');

      if (data.requires_mfa) {
        codeInput.style.display = 'block';
        codeInput.focus();
        return;
      }

      const saved = { token: data.access_token };
      if (data.mfa_session_token) saved.mfa_session_token = data.mfa_session_token;
      await chrome.storage.local.set(saved);
      passwordInput.value = '';
      codeInput.value = '';
      codeInput.style.display = 'none';
      showTrackerUI();
    } catch (error) {
      alert(`Login Error: ${error.message}`);
    }
  }

  function handleLogout() {
    chrome.storage.local.remove(['token'], () => {
      showLoginForm(); // Switch back to the login form
    });
  }

  async function handleTrackPage() {
    trackButton.disabled = true;
    messageEl.textContent = 'Sending to backend...';

    chrome.storage.local.get(['token'], async (result) => {
      if (!result.token) {
        messageEl.textContent = 'Error: Token missing. Please log out and in again.';
        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/pages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${result.token}`,
            'X-Request-Source': 'chrome-extension'  // ← ADDED THIS LINE
          },
          body: JSON.stringify({
            url: currentUrl, // Use the global var
            check_interval_minutes: 1440
            // Don't send display_name - let backend generate sequential name
          })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || 'API request failed');

        messageEl.textContent = 'Page tracked successfully!';
        checkIfPageIsTracked(); 
      } catch (error) {
        messageEl.textContent = `Error: ${error.message}`;
        trackButton.disabled = false;
      }
    });
  }

  function handleGoToDashboard() {
    chrome.tabs.create({ url: DASHBOARD_URL });
  }

  // --- Run on start ---
  checkLoginStatus();
});