ALTER TABLE investigation_cases
  DROP CONSTRAINT IF EXISTS investigation_cases_type_check;

ALTER TABLE investigation_cases
  ADD CONSTRAINT investigation_cases_type_check
  CHECK (
    type IN (
      'suspicious-email',
      'suspicious-url',
      'account-compromise',
      'endpoint-alert',
      'cloudflare-waf',
      'azure-exposure',
      'data-exfiltration',
      'insider-threat',
      'internal-fraud',
      'external-fraud',
      'business-email-compromise',
      'malware-execution',
      'dlp-incident',
      'unknown'
    )
  );
