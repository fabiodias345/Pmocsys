import 'package:flutter_test/flutter_test.dart';

import 'package:pmoc_app/features/checklist/air_quality_samples.dart';

void main() {
  test('sample drafts keep independent answers and completion state', () {
    final first = AirQualitySampleDraft(clientKey: 'sample-1');
    final second = AirQualitySampleDraft(clientKey: 'sample-2');

    first.textAnswers[9] = 'LAB-001';
    second.textAnswers[9] = 'LAB-002';

    expect(first.textAnswers[9], 'LAB-001');
    expect(second.textAnswers[9], 'LAB-002');
    expect(first.isComplete, isFalse);
    expect(second.isComplete, isFalse);
  });

  test('sample draft persists the laboratory link in the report payload', () {
    final sample = AirQualitySampleDraft(clientKey: 'sample-1')
      ..textAnswers[9] = 'LAB-001'
      ..labUrl = 'http://localhost:4173/qualidade-ar-laboratorio.html?token=abc';

    expect(sample.toJson()['labUrl'], contains('token=abc'));
  });
}
