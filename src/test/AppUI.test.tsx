import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';

// Mock ResizeObserver for React Flow in jsdom
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = MockResizeObserver;

describe('Word Expansion UI End-to-End Smoke Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.location.hash = '#/explorer';
  });

  it('initializes local IndexedDB workspace, renders synced Graph/Tree/List views, and navigates all tabs', async () => {
    render(<App />);

    // Wait for IndexedDB seeding & default Folders picker view
    await waitFor(
      () => {
        expect(screen.getByRole('tab', { name: /Folders/i })).toBeInTheDocument();
        expect(screen.getByText(/เลือกโฟลเดอร์คำศัพท์ที่ต้องการสำรวจ/i)).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    expect(screen.getByRole('link', { name: /skip to main content/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');

    // Drill into CEFR Levels folder -> B1 -> V
    fireEvent.click(screen.getByText(/CEFR Levels \(A1 – C1\)/i));
    await waitFor(() => {
      expect(screen.getByText(/B1 — Intermediate/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/B1 — Intermediate/i));
    await waitFor(() => {
      expect(screen.getByText(/เลือกโฟลเดอร์ตัวอักษร/i)).toBeInTheDocument();
    });

    // Switch to Graph view
    fireEvent.click(screen.getByRole('tab', { name: /Graph/i }));

    // Switch to Tree view and verify synced tree
    fireEvent.click(screen.getByRole('tab', { name: /Tree/i }));
    await waitFor(() => {
      expect(screen.getByText(/ซิงก์ข้อมูลเดียวกับ Knowledge Graph/i)).toBeInTheDocument();
    });

    // Switch to List view
    fireEvent.click(screen.getByRole('tab', { name: /List/i }));
    await waitFor(() => {
      expect(screen.getByText(/Active Nodes/i)).toBeInTheDocument();
    });

    // Navigate to Settings (Backup & Restore)
    fireEvent.click(screen.getByRole('button', { name: /^Settings$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Settings, Backup & Restore/i)).toBeInTheDocument();
      expect(screen.getByText(/Local IndexedDB Inventory/i)).toBeInTheDocument();
    });

    // Navigate to Quiz
    fireEvent.click(screen.getByRole('button', { name: /^Quiz$/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Vocabulary & Word Formation Quiz/i }),
      ).toBeInTheDocument();
    });

    // Navigate to Flashcards
    fireEvent.click(screen.getByRole('button', { name: /^Flashcards$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Flashcards \(SM-2\)/i)).toBeInTheDocument();
    });

    // Navigate to Home (CEFR A1-C2 + Learning Path)
    fireEvent.click(screen.getByRole('button', { name: /^Home$/i }));
    await waitFor(() => {
      expect(screen.getByText(/CEFR A1–C2 Vocabulary Distribution/i)).toBeInTheDocument();
    });
  });
});
