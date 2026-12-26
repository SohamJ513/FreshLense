// frontend/src/components/Dashboard/Dashboard.tsx
import React, { useState, useEffect } from 'react';
import { Typography, Box, Alert, CircularProgress, Snackbar, Paper, Button, Skeleton } from '@mui/material';
import { Add as AddIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { pagesAPI, TrackedPage, crawlAPI, UpdatedPageResponse } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import AddPageForm from './AddPageForm';
import PageList from './PageList';

const Dashboard: React.FC = () => {
  const [pages, setPages] = useState<TrackedPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [crawling, setCrawling] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<Set<string>>(new Set());
  const [showAddForm, setShowAddForm] = useState(false);
  const [checkingAllPages, setCheckingAllPages] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info';
  }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const fetchPages = async () => {
    try {
      const response = await pagesAPI.getAll();
      setPages(response.data);
      setError('');
    } catch (err: any) {
      console.error('Fetch pages error:', err);
      
      if (err.response?.status === 401) {
        setError('Please login again. Your session may have expired.');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setTimeout(() => {
          navigate('/login');
        }, 2000);
      } else {
        setError(err.response?.data?.detail || 'Failed to fetch pages');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      fetchPages();
    } else if (!authLoading && !isAuthenticated) {
      setLoading(false);
      setError('Please login to view your pages.');
    }
  }, [authLoading, isAuthenticated, navigate]);

  const handlePageAdded = (newPage: TrackedPage) => {
    setPages((prev) => [newPage, ...prev]);
    setShowAddForm(false);
    setSnackbar({
      open: true,
      message: 'Page added successfully!',
      severity: 'success',
    });
  };

  const handlePageDeleted = async (pageId: string) => {
    if (deleting.has(pageId)) return;
    
    setDeleting(prev => new Set(prev).add(pageId));
    
    try {
      await pagesAPI.delete(pageId);
      setPages((prev) => prev.filter((page) => page.id !== pageId));
      
      setSnackbar({
        open: true,
        message: 'Page deleted successfully!',
        severity: 'info',
      });
    } catch (err: any) {
      console.error('Delete page error:', err);
      setSnackbar({
        open: true,
        message: err.response?.data?.detail || 'Failed to delete page',
        severity: 'error',
      });
    } finally {
      setDeleting(prev => {
        const newSet = new Set(prev);
        newSet.delete(pageId);
        return newSet;
      });
    }
  };

  const handlePageUpdated = (updatedPage: TrackedPage | UpdatedPageResponse) => {
    const convertedPage: TrackedPage = 'check_interval_hours' in updatedPage 
      ? {
          id: updatedPage.id,
          user_id: '',
          url: updatedPage.url,
          display_name: updatedPage.display_name,
          check_interval_minutes: updatedPage.check_interval_hours * 60,
          is_active: updatedPage.status === 'active',
          created_at: updatedPage.created_at,
          last_checked: updatedPage.last_checked,
          last_change_detected: updatedPage.last_change_detected,
          current_version_id: updatedPage.current_version_id,
        }
      : updatedPage;
    
    setPages((prev) =>
      prev.map((page) => {
        if (page.id === convertedPage.id) {
          return {
            ...page,
            display_name: convertedPage.display_name,
            check_interval_minutes: convertedPage.check_interval_minutes,
            last_checked: convertedPage.last_checked || page.last_checked,
            last_change_detected: convertedPage.last_change_detected || page.last_change_detected,
            current_version_id: convertedPage.current_version_id || page.current_version_id,
          };
        }
        return page;
      })
    );
    
    setSnackbar({
      open: true,
      message: 'Page updated successfully!',
      severity: 'success',
    });
  };

  const handleCrawl = async (pageId: string) => {
    if (crawling.has(pageId)) return;

    setCrawling(prev => new Set(prev).add(pageId));
    
    try {
      const response = await crawlAPI.crawlPage(pageId);
      const result = response.data;

      const changeStatus = result.change_detected ? 'Change detected!' : 'No changes';
      setSnackbar({
        open: true,
        message: `Crawl completed! ${changeStatus}`,
        severity: result.change_detected ? 'success' : 'info',
      });

      await fetchPages();
      
    } catch (err: any) {
      console.error('Crawl error:', err);
      const errorMessage = err.response?.data?.detail || 'Crawl failed';
      setSnackbar({
        open: true,
        message: errorMessage,
        severity: 'error',
      });
    } finally {
      setCrawling(prev => {
        const newSet = new Set(prev);
        newSet.delete(pageId);
        return newSet;
      });
    }
  };

  const handleCheckAllPages = async () => {
    if (checkingAllPages || pages.length === 0) return;
    
    setCheckingAllPages(true);
    let successCount = 0;
    let changeCount = 0;
    
    setSnackbar({
      open: true,
      message: `Checking ${pages.length} pages...`,
      severity: 'info',
    });
    
    for (const page of pages) {
      if (page.is_active) {
        try {
          const response = await crawlAPI.crawlPage(page.id);
          if (response.data.change_detected) {
            changeCount++;
          }
          successCount++;
        } catch (err) {
          console.error(`Failed to check ${page.url}:`, err);
        }
      }
    }
    
    await fetchPages();
    
    setSnackbar({
      open: true,
      message: `Checked ${successCount} pages. ${changeCount} changes detected!`,
      severity: changeCount > 0 ? 'success' : 'info',
    });
    setCheckingAllPages(false);
  };

  const closeSnackbar = () => {
    setSnackbar(prev => ({ ...prev, open: false }));
  };

  const activePages = pages.filter(p => p.is_active).length;
  const pagesWithChanges = pages.filter(p => p.last_change_detected).length;
  const pendingPages = pages.filter(p => !p.last_checked).length;

  if (authLoading || loading) {
    return (
      <Box aria-busy="true" aria-label="Loading your pages">
        <Skeleton variant="text" width={220} height={48} />
        <Skeleton variant="rounded" height={96} sx={{ my: 3 }} />
        <Skeleton variant="rounded" height={260} />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return (
      <Box sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h5" gutterBottom>Please sign in</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>Sign in to see the pages you are watching.</Typography>
        <Button variant="contained" onClick={() => navigate('/login')}>Sign in</Button>
      </Box>
    );
  }

  const stats = [
    { label: 'Pages', value: pages.length },
    { label: 'Active', value: activePages },
    { label: 'With changes', value: pagesWithChanges },
    { label: 'Not checked yet', value: pendingPages },
  ];

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box sx={{ flex: '1 1 240px' }}>
          <Typography variant="h4" component="h1">Your pages</Typography>
          <Typography color="text.secondary">Pages you are watching for changes.</Typography>
        </Box>
        {pages.length > 0 && (
          <Button
            variant="outlined"
            startIcon={checkingAllPages ? <CircularProgress size={16} /> : <RefreshIcon />}
            onClick={handleCheckAllPages}
            disabled={checkingAllPages}
          >
            {checkingAllPages ? 'Checking all...' : 'Check all'}
          </Button>
        )}
        {!showAddForm && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setShowAddForm(true)}>
            Add page
          </Button>
        )}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>{error}</Alert>
      )}

      {showAddForm && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
          <AddPageForm onPageAdded={handlePageAdded} onCancel={() => setShowAddForm(false)} />
        </Paper>
      )}

      {pages.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
          {stats.map((stat) => (
            <Paper key={stat.label} variant="outlined" sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">{stat.label}</Typography>
              <Typography variant="h4" component="p">{stat.value}</Typography>
            </Paper>
          ))}
        </Box>
      )}

      {pages.length === 0 ? (
        <Paper variant="outlined" sx={{ p: { xs: 4, sm: 8 }, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>Watch your first page</Typography>
          <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 420, mx: 'auto' }}>
            Paste a link to a docs page, blog post or article. FreshLense checks it and records what changes.
          </Typography>
          {!showAddForm && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setShowAddForm(true)}>
              Add page
            </Button>
          )}
        </Paper>
      ) : (
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          <PageList
            pages={pages}
            onPageDeleted={handlePageDeleted}
            onPageUpdated={handlePageUpdated}
            onPageCrawl={handleCrawl}
            crawlingPages={crawling}
            deletingPages={deleting}
          />
        </Paper>
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={closeSnackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={snackbar.severity} onClose={closeSnackbar} variant="filled" sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default Dashboard;