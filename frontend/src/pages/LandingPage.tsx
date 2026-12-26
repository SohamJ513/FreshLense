// src/pages/LandingPage.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Container, Typography, Button, Paper, Chip } from '@mui/material';
import { CompareArrows, FactCheck, NotificationsActive, Analytics, ArrowForward } from '@mui/icons-material';

const steps = [
  { title: 'Add a link', text: 'Paste the address of a docs page, blog post or article.' },
  { title: 'FreshLense checks it', text: 'It visits the page on the schedule you choose and saves each new version.' },
  { title: 'See what changed', text: 'Compare versions side by side and check the claims in the text.' },
];

const features = [
  { icon: <CompareArrows />, title: 'Version comparison', text: 'Added and removed text is highlighted between any two versions.' },
  { icon: <FactCheck />, title: 'Fact checking', text: 'Claims are compared with what web sources say.' },
  { icon: <NotificationsActive />, title: 'Email alerts', text: 'Get an email when a watched page changes.' },
  { icon: <Analytics />, title: 'Analytics', text: 'See how often each page changes over time.' },
];

const diff = [
  { mark: ' ', text: 'Rate limits' },
  { mark: '-', text: 'Each key may send 100 requests per minute.' },
  { mark: '+', text: 'Each key may send 60 requests per minute.' },
  { mark: ' ', text: 'Retry after a 429 response.' },
];

const watched = [
  { page: 'React documentation', note: 'Checked 20 minutes ago', color: 'success' as const, status: 'Up to date' },
  { page: 'Company blog post', note: 'Added just now', color: 'info' as const, status: 'Not checked yet' },
];

const Logo = () => (
  <Typography component={Link} to="/" variant="h6" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 700 }}>
    FreshLense
  </Typography>
);

// A sample of the version comparison, the thing that sets the product apart.
const Preview = () => (
  <Paper
    variant="outlined"
    aria-label="Example of a detected change"
    sx={{ overflow: 'hidden', borderRadius: 3, boxShadow: '0 30px 60px -30px rgba(15, 23, 42, 0.35)' }}
  >
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.default' }}>
      {[0, 1, 2].map((i) => <Box key={i} sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'divider' }} />)}
      <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>Example: what changed</Typography>
    </Box>

    <Box sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Typography fontWeight={700}>Payments API guide</Typography>
        <Chip label="Changed" color="warning" size="small" variant="outlined" />
      </Box>
      <Box sx={{ fontFamily: 'Consolas, Menlo, monospace', fontSize: { xs: '0.75rem', sm: '0.82rem' }, borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider' }}>
        {diff.map((line) => (
          <Box
            key={line.text}
            sx={{
              display: 'flex', gap: 1.5, px: 1.5, py: 0.75,
              bgcolor: line.mark === '+' ? '#ecfdf5' : line.mark === '-' ? '#fef2f2' : 'transparent',
              color: line.mark === '+' ? '#065f46' : line.mark === '-' ? '#991b1b' : 'text.secondary',
            }}
          >
            <span>{line.mark}</span>
            <span>{line.text}</span>
          </Box>
        ))}
      </Box>

      {watched.map((row) => (
        <Box key={row.page} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, pt: 1.5, mt: 1.5, borderTop: 1, borderColor: 'divider' }}>
          <Box>
            <Typography variant="body2" fontWeight={600}>{row.page}</Typography>
            <Typography variant="caption" color="text.secondary">{row.note}</Typography>
          </Box>
          <Chip label={row.status} color={row.color} size="small" variant="outlined" />
        </Box>
      ))}
    </Box>
  </Paper>
);

// Signed-in visitors are redirected to the dashboard before this renders.
const LandingPage: React.FC = () => (
  <Box sx={{ bgcolor: 'background.paper', minHeight: '100vh' }}>
    <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'rgba(255, 255, 255, 0.85)', backdropFilter: 'blur(8px)', borderBottom: 1, borderColor: 'divider' }}>
      <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5, gap: 1 }}>
        <Logo />
        <Box sx={{ display: 'flex', gap: 1, whiteSpace: 'nowrap' }}>
          <Button component={Link} to="/login">Sign in</Button>
          <Button component={Link} to="/register" variant="contained">Get started</Button>
        </Box>
      </Container>
    </Box>

    <Box component="main">
      <Box
        sx={{
          borderBottom: 1,
          borderColor: 'divider',
          py: { xs: 7, md: 11 },
          // Soft blue glow over a faint grid.
          backgroundImage:
            'radial-gradient(ellipse 70% 60% at 75% 20%, rgba(37, 99, 235, 0.14), transparent),' +
            'linear-gradient(rgba(15, 23, 42, 0.04) 1px, transparent 1px),' +
            'linear-gradient(90deg, rgba(15, 23, 42, 0.04) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 44px 44px, 44px 44px',
        }}
      >
        <Container
          maxWidth="lg"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
            gap: { xs: 6, md: 8 },
            alignItems: 'center',
            '@media (prefers-reduced-motion: no-preference)': {
              '& > *': { animation: 'rise 0.6s ease-out both' },
              '& > *:nth-of-type(2)': { animationDelay: '0.15s' },
              '@keyframes rise': { from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'none' } },
            },
          }}
        >
          <Box>
            <Chip label="Website change monitoring and fact checking" color="primary" variant="outlined" sx={{ mb: 3, maxWidth: '100%' }} />
            <Typography component="h1" sx={{ fontSize: { xs: '2.4rem', md: '3.6rem' }, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.035em' }}>
              Know when a web page{' '}
              <Box component="span" sx={{ color: 'primary.main' }}>changes</Box>
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 2.5, mb: 4, fontSize: '1.15rem', lineHeight: 1.7, maxWidth: 500 }}>
              FreshLense watches the pages you depend on, shows you exactly what changed, and helps you check the facts.
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
              <Button component={Link} to="/register" variant="contained" size="large" endIcon={<ArrowForward />} sx={{ px: 3, py: 1.25 }}>
                Create an account
              </Button>
              <Button component={Link} to="/login" variant="outlined" size="large" sx={{ px: 3, bgcolor: 'background.paper' }}>
                Sign in
              </Button>
            </Box>
          </Box>

          <Preview />
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 7, md: 10 } }}>
        <Typography variant="h4" component="h2" textAlign="center" sx={{ mb: 5 }}>How it works</Typography>
        <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 4 }}>
          {steps.map((step, i) => (
            <Box component="li" key={step.title} sx={{ textAlign: 'center', px: 2 }}>
              <Box sx={{ width: 44, height: 44, mx: 'auto', mb: 2, borderRadius: '50%', bgcolor: 'primary.main', color: 'common.white', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
                {i + 1}
              </Box>
              <Typography variant="h6" component="h3" gutterBottom>{step.title}</Typography>
              <Typography color="text.secondary">{step.text}</Typography>
            </Box>
          ))}
        </Box>
      </Container>

      <Box sx={{ bgcolor: 'background.default', borderTop: 1, borderBottom: 1, borderColor: 'divider', py: { xs: 7, md: 10 } }}>
        <Container maxWidth="lg">
          <Typography variant="h4" component="h2" textAlign="center" sx={{ mb: 5 }}>What you get</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3, maxWidth: 900, mx: 'auto' }}>
            {features.map((feature) => (
              <Paper
                key={feature.title}
                variant="outlined"
                sx={{
                  p: 3, display: 'flex', gap: 2, borderRadius: 3,
                  transition: 'border-color 0.2s, box-shadow 0.2s',
                  '&:hover': { borderColor: 'primary.main', boxShadow: '0 16px 32px -20px rgba(37, 99, 235, 0.45)' },
                }}
              >
                <Box sx={{ flexShrink: 0, width: 44, height: 44, borderRadius: 2, bgcolor: 'rgba(37, 99, 235, 0.1)', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
                  {feature.icon}
                </Box>
                <Box>
                  <Typography variant="h6" component="h3">{feature.title}</Typography>
                  <Typography color="text.secondary">{feature.text}</Typography>
                </Box>
              </Paper>
            ))}
          </Box>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
        <Box sx={{ bgcolor: '#0f172a', color: 'common.white', borderRadius: 4, px: 3, py: { xs: 5, md: 7 }, textAlign: 'center', backgroundImage: 'radial-gradient(ellipse 60% 90% at 50% 0%, rgba(59, 130, 246, 0.35), transparent)' }}>
          <Typography variant="h4" component="h2" gutterBottom>Start watching your first page</Typography>
          <Typography sx={{ color: '#cbd5e1', mb: 3 }}>Add a link and FreshLense keeps an eye on it for you.</Typography>
          <Button component={Link} to="/register" variant="contained" size="large" endIcon={<ArrowForward />}>
            Create an account
          </Button>
        </Box>
      </Container>
    </Box>

    <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', py: 3 }}>
      <Container maxWidth="lg" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1 }}>
        <Logo />
        <Typography variant="body2" color="text.secondary">© {new Date().getFullYear()} FreshLense</Typography>
      </Container>
    </Box>
  </Box>
);

export default LandingPage;
