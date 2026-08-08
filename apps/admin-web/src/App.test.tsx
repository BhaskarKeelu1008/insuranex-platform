import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { App } from './App';

describe('Admin App', () => {
  it('renders login screen when unauthenticated', () => {
    vi.stubGlobal('fetch', vi.fn());
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('Sign in to your tenant workspace')).toBeInTheDocument();
  });
});
