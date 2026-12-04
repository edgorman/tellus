import { render, screen } from '@testing-library/react'
import App from './App'

const config = { siteUrl: 'https://tellus.example.com', siteName: 'tellus' }

describe('App', () => {
  it('shows the site name', () => {
    render(<App config={config} />)
    expect(screen.getByRole('heading', { level: 1, name: 'tellus' })).toBeInTheDocument()
  })

  it('links the GitHub repository and the deployed version when the config names them', () => {
    render(<App config={{ ...config, githubRepo: 'owner/repo', version: 'abc1234', environment: 'staging' }} />)
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/owner/repo')
    expect(screen.getByRole('link', { name: 'abc1234' })).toHaveAttribute('href', 'https://github.com/owner/repo/commit/abc1234')
    expect(screen.getByText('staging')).toBeInTheDocument()
  })

  it('omits the footer without a repository', () => {
    render(<App config={config} />)
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
  })
})
