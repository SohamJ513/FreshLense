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

const example = [
  { page: 'React documentation', note: 'Changed 2 hours ago', color: 'warning' as const, status: 'Changed' },
  { page: 'Payments API guide', note: 'Checked 20 minutes ago', color: 'success' as const, status: 'Up to date' },
  { page: 'Company blog post', note: 'Added just now', color: 'info' as const, status: 'Not checked yet' },
];

const Logo = () => (
  <Typography component={Link} to="/" variant="h6" sx={{ color: 'primary.main', textDecoration: 'none', fontWeight: 700 }}>
    FreshLense
  </Typography>
);

// Signed-in visitors are redirected to the dashboard before this renders.
const LandingPage: React.FC = () => (
  <Box sx={{ bgcolor: 'background.paper', minHeight: '100vh' }}>
    <Box component="header" sx={{ borderBottom: 1, borderColor: 'divider' }}>
      <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5, gap: 1 }}>
        <Logo />
        <Box sx={{ display: 'flex', gap: 1, whiteSpace: 'nowrap' }}>
          <Button component={Link} to="/login">Sign in</Button>
          <Button component={Link} to="/register" variant="contained">Get started</Button>
        </Box>
      </Container>
    </Box>

    <Box component="main">
      <Box sx={{ bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider', py: { xs: 6, md: 10 } }}>
        <Container maxWidth="lg" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' }, gap: 6, alignItems: 'center' }}>
          <Box>
            <Typography component="h1" sx={{ fontSize: { xs: '2.25rem', md: '3.25rem' }, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.03em' }}>
              Know when a web page changes
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 2, mb: 4, fontSize: '1.15rem', maxWidth: 520 }}>
              FreshLense watches the pages you depend on, shows you exactly what changed, and helps you check the facts.
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
              <Button component={Link} to="/register" variant="contained" size="large" endIcon={<ArrowForward />}>
                Create an account
              </Button>
              <Button component={Link} to="/login" variant="outlined" size="large">Sign in</Button>
            </Box>
          </Box>

          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography variant="overline" color="text.secondary">Example dashboard</Typography>
            {example.map((row) => (
              <Box key={row.page} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
                <Box>
                  <Typography fontWeight={600}>{row.page}</Typography>
                  <Typography variant="body2" color="text.secondary">{row.note}</Typography>
                </Box>
                <Chip label={row.status} color={row.color} size="small" variant="outlined" />
              </Box>
            ))}
          </Paper>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 8 } }}>
        <Typography variant="h4" component="h2" sx={{ mb: 4 }}>How it works</Typography>
        <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
          {steps.map((step, i) => (
            <Box component="li" key={step.title}>
              <Typography color="primary" fontWeight={700}>{i + 1}</Typography>
              <Typography variant="h6" component="h3">{step.title}</Typography>
              <Typography color="text.secondary">{step.text}</Typography>
            </Box>
          ))}
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mt: 6 }}>
          {features.map((feature) => (
            <Paper key={feature.title} variant="outlined" sx={{ p: 3 }}>
              <Box sx={{ color: 'primary.main', mb: 1 }}>{feature.icon}</Box>
              <Typography variant="h6" component="h3">{feature.title}</Typography>
              <Typography variant="body2" color="text.secondary">{feature.text}</Typography>
            </Paper>
          ))}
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
