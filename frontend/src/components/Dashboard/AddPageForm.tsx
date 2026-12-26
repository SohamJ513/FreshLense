// frontend/src/components/Dashboard/AddPageForm.tsx
import React, { useState } from 'react';
import { TextField, Button, Typography, Box, Alert, MenuItem } from '@mui/material';
import { pagesAPI, TrackedPage } from '../../services/api';

interface AddPageFormProps {
  onPageAdded: (page: TrackedPage) => void;
  onCancel?: () => void;
}

const AddPageForm: React.FC<AddPageFormProps> = ({ onPageAdded, onCancel }) => {
  const [url, setUrl] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [checkInterval, setCheckInterval] = useState(1440);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [touched, setTouched] = useState({
    url: false,
    displayName: false,
  });

  const intervalOptions = [
    { value: 60, label: '1 hour' },
    { value: 180, label: '3 hours' },
    { value: 360, label: '6 hours' },
    { value: 720, label: '12 hours' },
    { value: 1440, label: '24 hours' },
    { value: 4320, label: '3 days' },
    { value: 10080, label: '1 week' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const pageData = {
        url: url.trim(),
        display_name: displayName.trim() || undefined,
        check_interval_minutes: checkInterval,
      };

      const response = await pagesAPI.create(pageData);
      onPageAdded(response.data);
      
      setSuccess('Page added successfully!');
      setTimeout(() => {
        setUrl('');
        setDisplayName('');
        setCheckInterval(1440);
        setTouched({ url: false, displayName: false });
        setSuccess('');
      }, 2000);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to add page');
    } finally {
      setLoading(false);
    }
  };

  const isUrlValid = (url: string) => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  const getUrlError = () => {
    if (!touched.url) return '';
    if (!url) return ''; // the Add button is disabled until a link is typed
    if (!isUrlValid(url)) return 'Please enter a valid URL (e.g., https://example.com)';
    return '';
  };

  const urlError = getUrlError();
  const isFormValid = url && isUrlValid(url) && !loading;

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Typography variant="h6" component="h2">Add a page</Typography>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success">{success}</Alert>}
      <TextField
        label="Page link"
        placeholder="https://example.com/article"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onBlur={() => setTouched({ ...touched, url: true })}
        error={!!urlError}
        helperText={urlError}
        disabled={loading}
        required
        autoFocus
        fullWidth
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
        <TextField
          label="Name (optional)"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={loading}
        />
        <TextField
          select
          label="Check every"
          value={checkInterval}
          onChange={(e) => setCheckInterval(Number(e.target.value))}
          disabled={loading}
        >
          {intervalOptions.map((option) => (
            <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
          ))}
        </TextField>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        {onCancel && <Button onClick={onCancel} disabled={loading}>Cancel</Button>}
        <Button type="submit" variant="contained" disabled={!isFormValid}>
          {loading ? 'Adding...' : 'Add page'}
        </Button>
      </Box>
    </Box>
  );
};

export default AddPageForm;