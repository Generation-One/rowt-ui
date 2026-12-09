import { describe, expect, it } from 'vitest';
import {
  extractProjectId,
  formatRelativeTime,
  transformLink,
  transformLinks,
  transformProjects,
} from './data-transformers.js';

const sdkLink = {
  id: 'abc123def456',
  url: 'https://example.com/x',
  lifetimeClicks: 7,
} as never;

describe('data-transformers', () => {
  it('uses the link id as the short code and maps the click count', () => {
    const link = transformLink(sdkLink, 'project-1');
    expect(link.shortCode).toBe('abc123def456');
    expect(link.projectId).toBe('project-1');
    expect(link.clickCount).toBe(7);
  });

  it('turns a response that is not a list into an empty list', () => {
    // rowt-server answers 201 with an error message as a plain string when a request fails.
    expect(transformLinks('Unable to get links from project: x' as never)).toEqual([]);
    expect(transformProjects(undefined as never)).toEqual([]);
  });

  it('finds the project id under the names the server and the SDK use', () => {
    expect(extractProjectId({ projectId: 'a' })).toBe('a');
    expect(extractProjectId({ project_id: 'b' })).toBe('b');
    expect(extractProjectId({ project: { id: 'c' } })).toBe('c');
    expect(extractProjectId({})).toBeUndefined();
  });

  it('says how long ago a date was', () => {
    const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
    expect(formatRelativeTime(daysAgo(0))).toBe('Today');
    expect(formatRelativeTime(daysAgo(1))).toBe('Yesterday');
    expect(formatRelativeTime(daysAgo(3))).toBe('3 days ago');
    expect(formatRelativeTime(daysAgo(14))).toBe('2 weeks ago');
  });
});
