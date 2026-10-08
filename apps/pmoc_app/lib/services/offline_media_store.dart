import 'dart:typed_data';
import 'dart:io';
import 'dart:convert';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

class OfflineMediaStore {
  Future<String> save(
    Uint8List bytes,
    String executionId,
    String mediaId,
  ) async {
    final root = await getApplicationSupportDirectory();
    final directory = Directory(
      p.join(root.path, 'offline_media', executionId),
    );
    await directory.create(recursive: true);
    final safeMediaId = mediaId.replaceAll(RegExp(r'[^A-Za-z0-9_-]'), '_');
    final file = File(p.join(directory.path, '$safeMediaId.bin'));
    await file.writeAsBytes(bytes, flush: true);
    return file.path;
  }

  Future<Uint8List> read(String path) async => File(path).readAsBytes();

  Future<Map<String, dynamic>> storeRecord(
    Map<String, dynamic> source,
    String executionId,
  ) async {
    final record = jsonDecode(jsonEncode(source)) as Map<String, dynamic>;
    final photos = (record['photos'] as List? ?? const [])
        .whereType<Map>()
        .toList();
    for (var i = 0; i < photos.length; i++) {
      final photo = Map<String, dynamic>.from(photos[i]);
      final data = photo['data']?.toString();
      if (data != null && data.isNotEmpty) {
        photo['localPath'] = await save(
          base64Decode(data),
          executionId,
          'photo-$i',
        );
        photo.remove('data');
      }
      photos[i] = photo;
    }
    record['photos'] = photos;
    final signature = record['signature']?.toString();
    if (signature != null && signature.isNotEmpty) {
      record['signaturePath'] = await save(
        base64Decode(signature),
        executionId,
        'signature',
      );
      record.remove('signature');
    }
    final answers = (record['checklistAnswers'] as List? ?? const [])
        .whereType<Map>()
        .toList();
    for (var i = 0; i < answers.length; i++) {
      final answer = Map<String, dynamic>.from(answers[i]);
      final value = answer['value'];
      if (value is String && value.length > 200 && _isBase64(value)) {
        answer['localPath'] = await save(
          base64Decode(value),
          executionId,
          'answer-$i',
        );
        answer.remove('value');
      }
      answers[i] = answer;
    }
    record['checklistAnswers'] = answers;
    return record;
  }

  Future<Map<String, dynamic>> restoreRecord(
    Map<String, dynamic> source,
  ) async {
    final record = jsonDecode(jsonEncode(source)) as Map<String, dynamic>;
    final photos = (record['photos'] as List? ?? const [])
        .whereType<Map>()
        .toList();
    for (var i = 0; i < photos.length; i++) {
      final photo = Map<String, dynamic>.from(photos[i]);
      final path = photo.remove('localPath')?.toString();
      if (path != null) photo['data'] = base64Encode(await read(path));
      photos[i] = photo;
    }
    record['photos'] = photos;
    final signaturePath = record.remove('signaturePath')?.toString();
    if (signaturePath != null) {
      record['signature'] = base64Encode(await read(signaturePath));
    }
    final answers = (record['checklistAnswers'] as List? ?? const [])
        .whereType<Map>()
        .toList();
    for (var i = 0; i < answers.length; i++) {
      final answer = Map<String, dynamic>.from(answers[i]);
      final path = answer.remove('localPath')?.toString();
      final value = answer['value'];
      if (path != null ||
          (value is String && value.length > 200 && _isBase64(value))) {
        // Photo/signature bytes are sent once via photos/signature fields.
        answer['value'] = 'Evidência anexada';
      }
      answers[i] = answer;
    }
    record['checklistAnswers'] = answers;
    return record;
  }

  Future<void> deleteExecution(String executionId) async {
    final root = await getApplicationSupportDirectory();
    final directory = Directory(
      p.join(root.path, 'offline_media', executionId),
    );
    if (await directory.exists()) await directory.delete(recursive: true);
  }

  bool _isBase64(String value) =>
      RegExp(r'^[A-Za-z0-9+/]+={0,2}$').hasMatch(value);
}
