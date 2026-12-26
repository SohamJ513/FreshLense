// frontend/src/components/Layout/Navbar.tsx
import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  alpha,
  useScrollTrigger,
  Slide,
  Avatar,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Divider,
} from '@mui/material';
import {
  Analytics as AnalyticsIcon,
  Dashboard as DashboardIcon,
  FactCheck as FactCheckIcon,
  Logout as LogoutIcon,
  Settings as SettingsIcon,
  Person as PersonIcon,
  KeyboardArrowDown as KeyboardArrowDownIcon,
} from '@mui/icons-material';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

// Hide navbar on scroll down, show on scroll up
interface HideOnScrollProps {
  children: React.ReactElement;
}

function HideOnScroll(props: HideOnScrollProps) {
  const trigger = useScrollTrigger();
  return (
    <Slide appear={false} direction="down" in={!trigger}>
      {props.children}
    </Slide>
  );
}

const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const userMenuOpen = Boolean(anchorEl);

  const handleUserMenuClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleUserMenuClose = () => {
    setAnchorEl(null);
  };

  const handleProfileClick = () => {
    handleUserMenuClose();
    navigate('/profile');
  };

  const handleSettingsClick = () => {
    handleUserMenuClose();
    navigate('/settings');
  };

  const handleLogoutClick = () => {
    handleUserMenuClose();
    setLogoutDialogOpen(true);
  };

  const handleConfirmLogout = () => {
    setLogoutDialogOpen(false);
    logout();
    navigate('/');
  };

  const handleCancelLogout = () => {
    setLogoutDialogOpen(false);
  };

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: <DashboardIcon sx={{ mr: { xs: 0, md: 0.75 }, fontSize: 20 }} /> },
    { path: '/analytics', label: 'Analytics', icon: <AnalyticsIcon sx={{ mr: { xs: 0, md: 0.75 }, fontSize: 20 }} /> },
    { path: '/fact-check-direct', label: 'Direct Fact Check', icon: <FactCheckIcon sx={{ mr: { xs: 0, md: 0.75 }, fontSize: 20 }} /> },
  ];

  // Get user's initial for avatar
  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : 'U';

  return (
    <>
      <HideOnScroll>
        <AppBar 
          position="sticky" 
          elevation={0}
          sx={{
            bgcolor: 'background.paper',
            color: 'text.primary',
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Toolbar sx={{ px: { xs: 1, sm: 3 }, gap: { xs: 0.5, sm: 0 } }}>
            {/* Logo/Brand */}
            <Typography 
              variant="h6" 
              component={Link}
              to="/"
              sx={{ 
                flexGrow: 1, 
                textDecoration: 'none', 
                color: 'primary.main',
                fontWeight: 700,
                letterSpacing: '-0.5px',
                fontSize: '1.25rem',
                '&:hover': {
                  opacity: 0.9,
                },
                transition: 'opacity 0.2s ease',
              }}
            >
              FreshLense
            </Typography>
            
            {/* Navigation Links: icons only on phones */}
            <Box component="nav" sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0, md: 1 }, mr: { xs: 0, md: 2 } }}>
              {navItems.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Button
                    key={item.path}
                    component={Link}
                    to={item.path}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    sx={{
                      minWidth: 44,
                      px: { xs: 1, md: 1.5 },
                      color: active ? 'primary.main' : 'text.secondary',
                      bgcolor: active ? alpha('#2563eb', 0.08) : 'transparent',
                    }}
                  >
                    {item.icon}
                    <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{item.label}</Box>
                  </Button>
                );
              })}
            </Box>

            {/* User Section */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Button
                onClick={handleUserMenuClick}
                aria-label="Account menu"
                sx={{ color: 'text.primary', minWidth: 44, px: { xs: 0.5, sm: 1.5 } }}
              >
                <Avatar
                  sx={{
                    width: 32,
                    height: 32,
                    bgcolor: 'primary.main',
                    color: 'white',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    mr: { xs: 0, sm: 1 },
                  }}
                >
                  {userInitial}
                </Avatar>
                <Typography variant="body2" sx={{ fontWeight: 500, mr: 0.5, display: { xs: 'none', sm: 'block' } }}>
                  {user?.email?.split('@')[0]}
                </Typography>
                <KeyboardArrowDownIcon sx={{ fontSize: 18, opacity: 0.7, display: { xs: 'none', sm: 'block' } }} />
              </Button>
            </Box>
          </Toolbar>
        </AppBar>
      </HideOnScroll>

      {/* User Menu Dropdown */}
      <Menu
        anchorEl={anchorEl}
        open={userMenuOpen}
        onClose={handleUserMenuClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        PaperProps={{
          elevation: 4,
          sx: {
            mt: 1,
            minWidth: 220,
            borderRadius: 2,
            overflow: 'hidden',
            border: '1px solid',
            borderColor: '#e0e0e0',
            boxShadow: '0 8px 16px rgba(0,0,0,0.1)',
          },
        }}
      >
        <Box sx={{ px: 2, py: 1.5, bgcolor: '#fafafa' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, color: '#2563eb' }}>
            {user?.email}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Account
          </Typography>
        </Box>
        <Divider />
        <MenuItem onClick={handleProfileClick} sx={{ py: 1 }}>
          <ListItemIcon>
            <PersonIcon fontSize="small" color="primary" />
          </ListItemIcon>
          <ListItemText primary="Profile" />
        </MenuItem>
        <MenuItem onClick={handleSettingsClick} sx={{ py: 1 }}>
          <ListItemIcon>
            <SettingsIcon fontSize="small" color="primary" />
          </ListItemIcon>
          <ListItemText primary="Settings" />
        </MenuItem>
        <Divider />
        <MenuItem onClick={handleLogoutClick} sx={{ py: 1, color: '#d32f2f' }}>
          <ListItemIcon>
            <LogoutIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText primary="Logout" />
        </MenuItem>
      </Menu>

      {/* Logout Confirmation Dialog - Modern Design */}
      <Dialog
        open={logoutDialogOpen}
        onClose={handleCancelLogout}
        aria-labelledby="logout-dialog-title"
        PaperProps={{
          sx: {
            borderRadius: 2,
            width: { sm: 400 },
            overflow: 'hidden',
          }
        }}
      >
        <Box sx={{ bgcolor: '#d32f2f', p: 2, textAlign: 'center' }}>
          <LogoutIcon sx={{ fontSize: 48, color: 'white', mb: 1 }} />
          <DialogTitle id="logout-dialog-title" sx={{ p: 0, color: 'white', fontWeight: 'bold' }}>
            Confirm Logout
          </DialogTitle>
        </Box>
        <DialogContent sx={{ pt: 3, pb: 2 }}>
          <DialogContentText textAlign="center">
            Are you sure you want to log out? You will need to log in again to access your dashboard and monitored pages.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 2, justifyContent: 'center' }}>
          <Button 
            onClick={handleCancelLogout} 
            variant="outlined"
            sx={{ 
              textTransform: 'none',
              borderRadius: 2,
              px: 3,
              borderColor: '#e0e0e0',
              color: '#757575',
              '&:hover': {
                borderColor: '#2563eb',
                backgroundColor: alpha('#2563eb', 0.02),
              },
            }}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleConfirmLogout} 
            variant="contained" 
            color="error"
            sx={{ 
              textTransform: 'none',
              borderRadius: 2,
              px: 3,
              '&:hover': {
                backgroundColor: '#c62828',
                transform: 'translateY(-1px)',
                boxShadow: '0 4px 12px rgba(211, 47, 47, 0.3)',
              },
              transition: 'all 0.2s ease',
            }}
          >
            Logout
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default Navbar;