// frontend/src/components/Dashboard/PageList.tsx
import React, { useState } from "react";
import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, IconButton, Button, Chip, Tooltip,
  CircularProgress, Typography, Box, Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem,
  Alert, Link, useMediaQuery, useTheme,
} from "@mui/material";
import {
  Delete as DeleteIcon,
  Edit as EditIcon,
  Refresh as RefreshIcon,
  FactCheck as FactCheckIcon,
} from "@mui/icons-material";
import { useNavigate } from "react-router-dom";
import { TrackedPage, updatePage, PageUpdateData, UpdatedPageResponse } from "../../services/api";

interface PageListProps {
  pages: TrackedPage[];
  onPageDeleted: (pageId: string) => void;
  onPageUpdated: (updatedPage: TrackedPage) => void;
  onPageCrawl: (pageId: string) => Promise<void>;
  crawlingPages: Set<string>;
  deletingPages?: Set<string>;
}

const PageList: React.FC<PageListProps> = ({
  pages,
  onPageDeleted,
  onPageUpdated,
  onPageCrawl,
  crawlingPages,
  deletingPages = new Set(),
}) => {
  const navigate = useNavigate();
  const [editingPage, setEditingPage] = useState<TrackedPage | null>(null);
  const [editFormData, setEditFormData] = useState<PageUpdateData>({
    display_name: "",
    check_interval_hours: 24,
  });
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const theme = useTheme();
  const isNarrow = useMediaQuery(theme.breakpoints.down('md'));

  const formatDate = (dateString: string | null): string => {
    if (!dateString) return 'Never';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: '2-digit'
    });
  };

  const formatTimeAgo = (dateString: string | null): string => {
    if (!dateString) return 'Never';
    
    const now = new Date();
    const date = new Date(dateString);
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return `${Math.floor(diffInSeconds / 86400)}d ago`;
  };

  const getStatusChip = (page: TrackedPage) => {
    const [label, color] = !page.is_active ? (['Paused', 'default'] as const)
      : page.last_change_detected ? (['Changed', 'warning'] as const)
      : page.last_checked ? (['Up to date', 'success'] as const)
      : (['Not checked yet', 'info'] as const);
    const chip = <Chip label={label} color={color} size="small" variant="outlined" />;
    return page.last_change_detected
      ? <Tooltip title={`Last change: ${formatDate(page.last_change_detected)}`}>{chip}</Tooltip>
      : chip;
  };

  const formatInterval = (minutes: number): string =>
    minutes < 60 ? `${minutes} min`
      : minutes < 1440 ? `${Math.round(minutes / 60)} h`
      : `${Math.round(minutes / 1440)} d`;

  const hasVersionsForFactCheck = (page: TrackedPage): boolean => {
    return !!page.current_version_id;
  };

  const handleEditClick = (page: TrackedPage) => {
    setEditingPage(page);
    setEditFormData({
      display_name: page.display_name || "",
      check_interval_hours: Math.round(page.check_interval_minutes / 60),
    });
    setEditError(null);
  };

  const handleEditSubmit = async () => {
    if (!editingPage) return;

    setEditLoading(true);
    setEditError(null);

    try {
      const updatedPageResponse: UpdatedPageResponse = await updatePage(editingPage.id, editFormData);
      
      const updatedPage: TrackedPage = {
        id: updatedPageResponse.id,
        user_id: editingPage.user_id,
        url: updatedPageResponse.url,
        display_name: updatedPageResponse.display_name,
        check_interval_minutes: updatedPageResponse.check_interval_hours * 60,
        is_active: updatedPageResponse.status === 'active',
        created_at: updatedPageResponse.created_at,
        last_checked: updatedPageResponse.last_checked,
        last_change_detected: updatedPageResponse.last_change_detected,
        current_version_id: updatedPageResponse.current_version_id,
      };
      
      onPageUpdated(updatedPage);
      setEditingPage(null);
    } catch (err: any) {
      setEditError(err.response?.data?.detail || 'Failed to update page');
    } finally {
      setEditLoading(false);
    }
  };

  const intervalOptions = [
    { value: 1, label: '1 hour' },
    { value: 6, label: '6 hours' },
    { value: 12, label: '12 hours' },
    { value: 24, label: '24 hours' },
    { value: 72, label: '3 days' },
    { value: 168, label: '1 week' },
  ];

  const getShortUrl = (url: string): string => {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace('www.', '');
    } catch {
      return url.length > 35 ? url.substring(0, 32) + '...' : url;
    }
  };

  const renderName = (page: TrackedPage) => (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" fontWeight={600} noWrap>
        {page.display_name || getShortUrl(page.url)}
      </Typography>
      <Link href={page.url} target="_blank" rel="noopener noreferrer" variant="body2" underline="hover" noWrap display="block" title={page.url}>
        {getShortUrl(page.url)}
      </Link>
    </Box>
  );

  const renderActions = (page: TrackedPage) => (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: { xs: 'flex-start', md: 'flex-end' }, gap: 1 }}>
      <Button
        variant="contained"
        size="small"
        onClick={() => onPageCrawl(page.id)}
        disabled={crawlingPages.has(page.id) || !page.is_active}
        startIcon={crawlingPages.has(page.id) ? <CircularProgress size={14} color="inherit" /> : <RefreshIcon />}
      >
        {crawlingPages.has(page.id) ? 'Checking...' : 'Check now'}
      </Button>
      <Tooltip title={hasVersionsForFactCheck(page) ? 'Check the claims on this page' : 'Check the page first'}>
        <span>
          <Button
            variant="outlined"
            size="small"
            onClick={() => navigate(`/fact-check/${page.id}`)}
            disabled={!hasVersionsForFactCheck(page)}
            startIcon={<FactCheckIcon />}
          >
            Fact check
          </Button>
        </span>
      </Tooltip>
      <Tooltip title="Edit">
        <span>
          <IconButton aria-label="Edit page" size="small" onClick={() => handleEditClick(page)} disabled={!page.is_active}>
            <EditIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Delete">
        <span>
          <IconButton
            aria-label="Delete page"
            size="small"
            disabled={deletingPages.has(page.id)}
            onClick={() => {
              if (window.confirm(`Delete "${page.display_name || page.url}"?`)) {
                onPageDeleted(page.id);
              }
            }}
          >
            {deletingPages.has(page.id) ? <CircularProgress size={16} /> : <DeleteIcon fontSize="small" />}
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );

  return (
    <>
      {isNarrow ? (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {pages.map((page) => (
            <Box component="li" key={page.id} sx={{ p: 2, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                {renderName(page)}
                {getStatusChip(page)}
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>
                Checked {formatTimeAgo(page.last_checked).toLowerCase()} · every {formatInterval(page.check_interval_minutes)}
              </Typography>
              {renderActions(page)}
            </Box>
          ))}
        </Box>
      ) : (
        <TableContainer>
          <Table sx={{ tableLayout: 'auto' }}>
            <TableHead>
              <TableRow>
                <TableCell>Page</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Last checked</TableCell>
                <TableCell>Every</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pages.map((page) => (
                <TableRow key={page.id} hover>
                  <TableCell sx={{ maxWidth: 260 }}>{renderName(page)}</TableCell>
                  <TableCell>{getStatusChip(page)}</TableCell>
                  <TableCell>
                    <Typography variant="body2" title={formatDate(page.last_checked)} noWrap>
                      {formatTimeAgo(page.last_checked)}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatInterval(page.check_interval_minutes)}</TableCell>
                  <TableCell align="right">{renderActions(page)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Edit Dialog */}
      <Dialog open={!!editingPage} onClose={() => setEditingPage(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit page</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              label="Name"
              value={editFormData.display_name}
              onChange={(e) => setEditFormData({ ...editFormData, display_name: e.target.value })}
              fullWidth
              disabled={editLoading}
            />
            <TextField label="Link" value={editingPage?.url || ''} fullWidth disabled />
            <TextField
              select
              label="Check every"
              value={editFormData.check_interval_hours}
              onChange={(e) => setEditFormData({ ...editFormData, check_interval_hours: parseInt(e.target.value) })}
              fullWidth
              disabled={editLoading}
            >
              {intervalOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
              ))}
            </TextField>
            {editError && <Alert severity="error">{editError}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEditingPage(null)} disabled={editLoading}>Cancel</Button>
          <Button variant="contained" onClick={handleEditSubmit} disabled={editLoading}>
            {editLoading ? 'Saving...' : 'Save changes'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default PageList;