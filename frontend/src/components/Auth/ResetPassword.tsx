// frontend/src/components/Auth/ResetPassword.tsx
import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Container,
  Paper,
  TextField,
  Button,
  Typography,
  Box,
  Alert,
  useTheme,
  alpha,
  CircularProgress,
} from '@mui/material';
import { LockReset, CheckCircle, ArrowBack } from '@mui/icons-material';
import { authAPI } from '../../services/api';

const ResetPassword: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  
  const theme = useTheme();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Client-side validation
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    if (!token) {
      setError('Invalid reset link. Please request a new password reset.');
      return;
    }

    setLoading(true);

    try {
      await authAPI.resetPassword(token, password);
      setSuccess(true);
      
      // Redirect to login after 3 seconds
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to reset password. The link may have expired or is invalid.');
    } finally {
      setLoading(false);
    }
  };

  // Success state
  if (success) {
    return (
      <Container maxWidth="sm">
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            py: 4,
          }}
        >
          <Box sx={{ width: '100%', maxWidth: 450 }}>
            {/* Header Branding */}
            <Box sx={{ textAlign: 'center', mb: 4 }}>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 80,
                  height: 80,
                  borderRadius: '50%',
                  background: theme.palette.success.main,
                  color: 'white',
                  mb: 2,
                }}
              >
                <CheckCircle sx={{ fontSize: 40 }} />
              </Box>
              <Typography
                variant="h4"
                component="h1"
                fontWeight="800"
                gutterBottom
                sx={{
                  background: theme.palette.success.main,
                  backgroundClip: 'text',
                  WebkitBackgroundClip: 'text',
                  color: 'transparent',
                }}
              >
                Password Reset!
              </Typography>
            </Box>

            <Paper
              variant="outlined"
              sx={{
                padding: 4,
                borderRadius: 2,
                background: 'white',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <Box textAlign="center">
                <Typography variant="h6" gutterBottom color="success.main">
                  Success!
                </Typography>
                <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
                  Your password has been successfully reset. You will be redirected to the login page in a few seconds.
                </Typography>
                
                <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Button 
                    variant="outlined"
                    onClick={() => navigate('/login')}
                    startIcon={<ArrowBack />}
                  >
                    Go to Login Now
                  </Button>
                  <Button 
                    variant="contained" 
                    onClick={() => navigate('/')}
                    sx={{
                      background: theme.palette.primary.main,
                    }}
                  >
                    Go to Homepage
                  </Button>
                </Box>
              </Box>
            </Paper>

            {/* Footer Links */}
            <Box sx={{ textAlign: 'center', mt: 3 }}>
              <Typography variant="body2" color="text.secondary">
                © {new Date().getFullYear()} FreshLense. All rights reserved.
              </Typography>
            </Box>
          </Box>
        </Box>
      </Container>
    );
  }

  // Invalid token state
  if (!token) {
    return (
      <Container maxWidth="sm">
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            py: 4,
          }}
        >
          <Box sx={{ width: '100%', maxWidth: 450 }}>
            <Paper
              variant="outlined"
              sx={{
                padding: 4,
                borderRadius: 2,
                background: 'white',
                textAlign: 'center',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <Typography variant="h5" gutterBottom color="error">
                Invalid Reset Link
              </Typography>
              <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
                This password reset link is invalid or has expired. Please request a new password reset link.
              </Typography>
              
              <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                <Button 
                  variant="outlined"
                  onClick={() => navigate('/login')}
                  startIcon={<ArrowBack />}
                >
                  Back to Login
                </Button>
                <Button 
                  variant="contained"
                  onClick={() => navigate('/forgot-password')}
                  sx={{
                    background: theme.palette.primary.main,
                  }}
                >
                  Request New Link
                </Button>
              </Box>
            </Paper>
          </Box>
        </Box>
      </Container>
    );
  }

  // Main reset password form
  return (
    <Container maxWidth="sm">
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          py: 4,
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 450 }}>
          {/* Header Branding */}
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 60,
                height: 60,
                borderRadius: 3,
                background: theme.palette.primary.main,
                color: 'white',
                fontWeight: 'bold',
                fontSize: '1.5rem',
                mb: 2,
              }}
            >
              FL
            </Box>
            <Typography
              variant="h4"
              component="h1"
              fontWeight="800"
              gutterBottom
              sx={{
                background: theme.palette.primary.main,
                backgroundClip: 'text',
                WebkitBackgroundClip: 'text',
                color: 'transparent',
              }}
            >
              FreshLense
            </Typography>
            <Typography variant="h6" color="text.secondary" fontWeight="500">
              Set New Password
            </Typography>
          </Box>

          <Paper
            variant="outlined"
            sx={{
              padding: 4,
              borderRadius: 2,
              background: 'white',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <Typography 
              variant="body2" 
              color="text.secondary" 
              sx={{ mb: 3 }} 
              align="center"
            >
              Enter your new password below. Make sure it's strong and secure.
            </Typography>

            {error && (
              <Alert 
                severity="error" 
                sx={{ 
                  mb: 3,
                  borderRadius: 2,
                  border: `1px solid ${theme.palette.error.light}`,
                }}
              >
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit}>
              <TextField
                fullWidth
                label="New Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                margin="normal"
                required
                disabled={loading}
                helperText="Must be at least 6 characters long"
                sx={{
                  mb: 2,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                    '&:hover fieldset': {
                      borderColor: theme.palette.primary.main,
                    },
                  },
                }}
              />
              
              <TextField
                fullWidth
                label="Confirm New Password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                margin="normal"
                required
                disabled={loading}
                sx={{
                  mb: 3,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: 2,
                    '&:hover fieldset': {
                      borderColor: theme.palette.primary.main,
                    },
                  },
                }}
              />
              
              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                startIcon={loading ? <CircularProgress size={20} /> : <LockReset />}
                disabled={loading || !password || !confirmPassword}
                sx={{
                  py: 1.5,
                  borderRadius: 3,
                  fontSize: '1.1rem',
                  fontWeight: 600,
                  background: theme.palette.primary.main,
                  boxShadow: `0 4px 15px ${alpha(theme.palette.primary.main, 0.3)}`,
                  '&:hover': {
                    transform: 'translateY(-1px)',
                    boxShadow: `0 6px 20px ${alpha(theme.palette.primary.main, 0.4)}`,
                  },
                  '&:disabled': {
                    background: theme.palette.action.disabled,
                    transform: 'none',
                    boxShadow: 'none',
                  },
                  transition: 'all 0.2s ease-in-out',
                }}
              >
                {loading ? 'Resetting...' : 'Reset Password'}
              </Button>
            </Box>

            <Box sx={{ textAlign: 'center', mt: 3 }}>
              <Button 
                variant="text"
                onClick={() => navigate('/login')}
                startIcon={<ArrowBack />}
                sx={{
                  color: theme.palette.primary.main,
                  fontWeight: 500,
                }}
              >
                Back to Login
              </Button>
            </Box>
          </Paper>

          {/* Footer Links */}
          <Box sx={{ textAlign: 'center', mt: 3 }}>
            <Typography variant="body2" color="text.secondary">
              © {new Date().getFullYear()} FreshLense. All rights reserved.
            </Typography>
          </Box>
        </Box>
      </Box>
    </Container>
  );
};

export default ResetPassword;