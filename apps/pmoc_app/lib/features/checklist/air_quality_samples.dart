import 'dart:typed_data';

class AirQualitySampleDraft {
  AirQualitySampleDraft({required this.clientKey});

  final String clientKey;
  final textAnswers = <int, String>{};
  Uint8List? photo;
  String? labUrl;

  bool get isComplete =>
      (textAnswers[9]?.trim().isNotEmpty ?? false) && photo != null;

  Map<String, dynamic> toJson() => {
    'clientKey': clientKey,
    'sampleId': textAnswers[9]?.trim(),
    'collectionPoint': textAnswers[2]?.trim(),
    if (labUrl != null) 'labUrl': labUrl,
  };
}
