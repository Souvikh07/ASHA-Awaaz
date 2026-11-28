import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../store/AuthContext';
import { ToastProvider } from '../store/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { RiskBanner } from '../components/RiskBanner';
import { GovVisitForm } from '../components/GovVisitForm';
import { VoiceFlow } from '../components/VoiceFlow';
import { api } from '../services/api';

function renderWithProviders(ui) {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('ASHA Awaaz Frontend Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  test('LoginPage renders hero, Demo Mode button, and language switcher', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByText(/बोलो\. भरो\. भेज दो\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /डेमो मोड से शुरू करें/i })).toBeInTheDocument();

    // Switch UI language to English (2-option toggle: हिंदी / English)
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText(/Speak\. Fill\. Submit\./i)).toBeInTheDocument();
  });

  test('RiskBanner displays high-risk alert, PHC referral badge, and non-diagnosis disclaimer', () => {
    renderWithProviders(
      <RiskBanner
        risk={{
          riskFlag: 'high',
          riskReasons: ['Critical BP (162/110 mmHg)', 'Severe Anemia (Hb 6.5 g/dL < 7)']
        }}
      />
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/उच्च जोखिम/i)).toBeInTheDocument();
    expect(screen.getByText(/Critical BP/i)).toBeInTheDocument();
    expect(screen.getByText(/निदान नहीं है/i)).toBeInTheDocument();
  });

  test('GovVisitForm renders portal disclaimer header, basic mode badge, and field values', () => {
    renderWithProviders(
      <GovVisitForm
        draft={{
          patientName: 'Rekha Devi',
          visitType: 'ANC',
          visitNumber: 3,
          bp: { systolic: 130, diastolic: 80, status: 'normal' },
          weightKg: 50,
          hemoglobin: 10.5,
          medicines: [{ name: 'Calcium', quantity: 30, given: true }]
        }}
        confidences={{ patientName: 0.9, bp: 0.9, weightKg: 0.9, hemoglobin: 0.9 }}
        selectedBeneficiary={{
          _id: '507f1f77bcf86cd799439011',
          name: 'Rekha Devi',
          husbandOrFatherName: 'Suresh Sah',
          village: 'Rampurwa'
        }}
        onChangeDraft={() => {}}
        onOpenBeneficiaryPicker={() => {}}
        onFieldMic={() => {}}
        extractionMode="basic"
        warnings={[{ field: 'visitNumber', message: 'Visit #3 already exists' }]}
      />
    );

    expect(screen.getByText(/डेमो पोर्टल/i)).toBeInTheDocument();
    expect(screen.getByText(/बेसिक मोड/i)).toBeInTheDocument();
    expect(screen.getByText(/Visit #3 already exists/i)).toBeInTheDocument();
    expect(screen.getByText('Rekha Devi')).toBeInTheDocument();
  });

  test('VoiceFlow: tapping sample utterance parses text, fills form, and saves confirmed visit', async () => {
    const parseSpy = vi.spyOn(api, 'parseText').mockResolvedValue({
      success: true,
      isHealthVisit: true,
      transcript: 'Rekha ka BP ek sau tees by assi hai, weight pachaas kilo, calcium ki tees goli di.',
      extractionMode: 'basic',
      visits: [
        {
          extracted: {
            patientName: 'Rekha Devi',
            visitType: 'ANC',
            visitNumber: 3,
            bp: { systolic: 130, diastolic: 80, status: 'normal' },
            weightKg: 50,
            hemoglobin: null,
            temperatureC: null,
            babyWeightKg: null,
            medicines: [{ name: 'Calcium', quantity: 30, given: true }],
            dangerSigns: [],
            nextVisitDate: '2026-12-05'
          },
          confidences: { patientName: 0.9, bp: 0.9, weightKg: 0.9 },
          matchedBeneficiaries: {
            status: 'exact',
            selectedBeneficiaryId: '507f1f77bcf86cd799439011',
            disambiguationRequired: false,
            matches: [
              {
                _id: '507f1f77bcf86cd799439011',
                name: 'Rekha Devi',
                husbandOrFatherName: 'Suresh Sah',
                village: 'Rampurwa',
                type: 'pregnant'
              }
            ]
          },
          warnings: [],
          risk: { riskFlag: 'none', riskReasons: [] },
          summaryText: 'Rekha Devi, teesra ANC visit. BP 130/80. Calcium di gayi. Kya sab sahi hai?'
        }
      ]
    });

    const saveSpy = vi.spyOn(api, 'createVisit').mockResolvedValue({
      success: true,
      visit: { _id: 'visit123' }
    });

    const onVisitSaved = vi.fn();

    renderWithProviders(
      <VoiceFlow onVisitSaved={onVisitSaved} queueVisit={vi.fn()} isOnline={true} />
    );

    const sampleBtn = screen.getByRole('button', { name: /सुनीता देवी \(ANC 3, BP 110\/70\)/i });
    fireEvent.click(sampleBtn);

    await waitFor(() => {
      expect(parseSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Rekha Devi, teesra ANC visit/i)).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole('button', { name: /हाँ, सेव करें/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(onVisitSaved).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/सेव हो गया/i)).toBeInTheDocument();
    });
  });

  test('VoiceFlow: opens TapFallbackForm after 2 noisy/low-confidence failures', async () => {
    vi.spyOn(api, 'parseText').mockResolvedValue({
      success: true,
      isHealthVisit: false,
      nonVisitReason: 'आवाज़ साफ़ नहीं आई, फिर बोलिए',
      visits: []
    });
    vi.spyOn(api, 'listBeneficiaries').mockResolvedValue({ success: true, beneficiaries: [] });

    renderWithProviders(<VoiceFlow onVisitSaved={vi.fn()} queueVisit={vi.fn()} isOnline={true} />);

    const noisyBtn = screen.getByRole('button', { name: /शोर वाला ऑडियो/i });
    fireEvent.click(noisyBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/आवाज़ साफ़ नहीं आई, फिर बोलिए/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(noisyBtn);
    await waitFor(() => {
      expect(screen.getByText(/बटन दबाकर विज़िट भरें/i)).toBeInTheDocument();
    });
  });

  test('GovVisitForm per-field small mic activates listening and applies field correction', async () => {
    let capturedInstance = null;
    window.SpeechRecognition = class {
      start() {
        capturedInstance = this;
      }
      stop() {}
    };

    vi.spyOn(api, 'parseText').mockResolvedValue({
      success: true,
      isHealthVisit: true,
      transcript: 'Sunita Devi ka teesra checkup',
      extractionMode: 'ai',
      visits: [
        {
          extracted: {
            patientName: 'Sunita Devi',
            visitType: 'ANC',
            visitNumber: 3,
            bp: { systolic: 120, diastolic: 80, status: 'normal' },
            weightKg: 50,
            medicines: []
          },
          confidences: { weightKg: 0.9 },
          matchedBeneficiaries: { status: 'exact', selectedBeneficiaryId: '507f1f77bcf86cd799439011', matches: [{ _id: '507f1f77bcf86cd799439011', name: 'Sunita Devi', husbandOrFatherName: 'Ramesh', village: 'Rampurwa' }] },
          warnings: [],
          risk: { riskFlag: 'none', riskReasons: [] },
          summaryText: 'Sunita Devi, teesra ANC visit.'
        }
      ]
    });

    const correctSpy = vi.spyOn(api, 'correctDraft').mockResolvedValue({
      success: true,
      extracted: {
        patientName: 'Sunita Devi',
        visitType: 'ANC',
        visitNumber: 3,
        bp: { systolic: 120, diastolic: 80, status: 'normal' },
        weightKg: 55,
        medicines: []
      },
      confidences: { weightKg: 0.95 },
      matchedBeneficiaries: { status: 'exact', selectedBeneficiaryId: '507f1f77bcf86cd799439011', matches: [{ _id: '507f1f77bcf86cd799439011', name: 'Sunita Devi', husbandOrFatherName: 'Ramesh', village: 'Rampurwa' }] },
      warnings: [],
      risk: { riskFlag: 'none', riskReasons: [] },
      summaryText: 'Weight updated to 55 kg.'
    });

    renderWithProviders(<VoiceFlow onVisitSaved={vi.fn()} queueVisit={vi.fn()} isOnline={true} />);
    fireEvent.click(screen.getByRole('button', { name: /सुनीता देवी/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Re-dictate वजन/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/Re-dictate वजन/i));
    expect(screen.getByText(/सुन रही हूँ \(वजन\)/i)).toBeInTheDocument();

    // Simulate Web Speech final result inside act()
    await act(async () => {
      capturedInstance.onresult({
        results: {
          length: 1,
          0: { isFinal: true, 0: { transcript: '55' } }
        }
      });
    });

    await waitFor(() => {
      expect(correctSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          correctionText: 'vajan 55',
          fieldHint: 'weight'
        })
      );
      expect(screen.getByText('Weight updated to 55 kg.')).toBeInTheDocument();
    });

    // Live risk evaluation on manual edit: typing Hb 6.5 immediately triggers High Risk banner
    const hbInput = screen.getByPlaceholderText('10.5');
    fireEvent.change(hbInput, { target: { value: '6.5' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/Severe Anemia/i)).toBeInTheDocument();

    delete window.SpeechRecognition;
  });
});
