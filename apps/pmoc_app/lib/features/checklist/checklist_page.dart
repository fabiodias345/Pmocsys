// O lint use_null_aware_elements sugere ? para coleções; aqui o bloco condicional
// monta um widget composto (ajuda textual), então a forma explícita é intencional.
// ignore_for_file: use_null_aware_elements

import 'dart:convert';
import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';

import '../../services/api_client.dart';
import '../../services/offline_store.dart';
import '../../services/offline_media_store.dart';
import '../../services/offline_sync_service.dart';
import '../../services/robot_evidence_rules.dart';
import '../ordens_servico/services_page.dart';
import 'air_quality_samples.dart';
import 'checklist_support.dart';

/// Dados para enviar a conclusão ao servidor (POST /app/sync).
class ChecklistSubmission {
  const ChecklistSubmission({
    required this.api,
    required this.session,
    required this.orderId,
    required this.equipmentId,
    required this.serviceType,
    this.roomEvaluationId,
    this.roomQrCode,
    this.preventiveFinal = true,
    this.executionTeamSnapshot,
  });

  final ApiClient api;
  final ApiSession session;
  final int orderId;
  final int? equipmentId;
  final String serviceType;
  final int? roomEvaluationId;
  final String? roomQrCode;
  final bool preventiveFinal;
  final Map<String, dynamic>? executionTeamSnapshot;
}

class ChecklistPage extends StatefulWidget {
  const ChecklistPage({
    super.key,
    required this.service,
    required this.onComplete,
    this.checklist,
    this.submission,
  });

  final ServiceRecord service;
  final RouteChecklist? checklist;
  final ChecklistSubmission? submission;
  final VoidCallback onComplete;

  @override
  State<ChecklistPage> createState() => _ChecklistPageState();
}

class _ChecklistPageState extends State<ChecklistPage>
    with WidgetsBindingObserver {
  final _formKey = GlobalKey<FormState>();
  final _picker = ImagePicker();

  /// Respostas por campo: id -> valor (texto/número) ou foto (bytes).
  final _textAnswers = <int, String>{};
  final _yesNoAnswers = <int, bool>{};
  final _photos = <int, Uint8List>{};
  final _textControllers = <int, TextEditingController>{};
  final _fieldFocusNodes = <int, FocusNode>{};
  final _nonConformityDescriptions = <int, String>{};
  final _confirmedEpis = <String>{};
  Uint8List? _signature;
  ResponsibleRecord? _responsibleRecord;
  RobotEvidenceSession? _robotEvidence;
  Uint8List? _initialPhoto;
  Uint8List? _finalPhoto;
  Uint8List? _airQualityRoomPhoto;
  Position? _startPosition;
  String? _gpsError;
  bool _submitting = false;
  bool _capturingGps = false;
  bool _workAtHeight = false;
  bool _creatingAirQualityLabLink = false;
  String? _airQualityLabUrl;
  final _airQualitySamples = <AirQualitySampleDraft>[
    AirQualitySampleDraft(clientKey: 'sample-1'),
  ];
  int _airQualitySampleSequence = 1;

  DateTime _startedAt = DateTime.now();
  Map<String, dynamic>? _executionTeamSnapshot;
  Timer? _draftTimer;
  bool _restoringDraft = false;
  bool _savingDraft = false;
  bool _saveAgain = false;
  Timer? _syncTimer;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;

  @override
  void setState(VoidCallback fn) {
    super.setState(fn);
    if (widget.submission != null && !_restoringDraft) unawaited(_saveDraft());
  }

  String get _executionId {
    final submission = widget.submission!;
    final owner =
        submission.session.technician['id'] ??
        submission.session.technicianName;
    final safeOwner = owner.toString().replaceAll(
      RegExp(r'[^A-Za-z0-9_-]'),
      '_',
    );
    return '$safeOwner-${submission.orderId}-${submission.roomEvaluationId ?? 0}';
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (widget.submission != null) {
      _executionTeamSnapshot = widget.submission!.executionTeamSnapshot == null
          ? null
          : Map<String, dynamic>.from(
              widget.submission!.executionTeamSnapshot!,
            );
      _prefillRoomQr();
      unawaited(_restoreDraft().catchError((_) => _restoringDraft = false));
      _draftTimer = Timer.periodic(
        const Duration(seconds: 2),
        (_) => _saveDraft(),
      );
      final submission = widget.submission!;
      _connectivitySubscription = Connectivity().onConnectivityChanged.listen((
        _,
      ) {
        unawaited(
          OfflineSyncService(
            api: submission.api,
            session: submission.session,
          ).syncPending(),
        );
        unawaited(_retryOnlineIntegrations());
      });
      _syncTimer = Timer.periodic(
        const Duration(seconds: 30),
        (_) => OfflineSyncService(
          api: submission.api,
          session: submission.session,
        ).syncPending(),
      );
    }
    if (_usesStandardEvidence) _captureStartGps();
  }

  Future<void> _retryOnlineIntegrations() async {
    if (!mounted || _restoringDraft || widget.submission == null) return;
    if (_isAirQualityService) {
      for (final sample in _airQualitySamples) {
        if (sample.isComplete &&
            (sample.labUrl == null || sample.labUrl!.isEmpty)) {
          await _createAirQualitySampleLabLink(sample);
        }
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && widget.submission != null) {
      final submission = widget.submission!;
      unawaited(
        OfflineSyncService(
          api: submission.api,
          session: submission.session,
        ).syncPending(),
      );
      unawaited(_retryOnlineIntegrations());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _draftTimer?.cancel();
    _syncTimer?.cancel();
    _connectivitySubscription?.cancel();
    if (widget.submission != null) unawaited(_saveDraft());
    for (final controller in _textControllers.values) {
      controller.dispose();
    }
    for (final node in _fieldFocusNodes.values) {
      node.dispose();
    }
    super.dispose();
  }

  Future<void> _saveDraft() async {
    if (_restoringDraft || widget.submission == null) return;
    if (_savingDraft) {
      _saveAgain = true;
      return;
    }
    _savingDraft = true;
    try {
      final submission = widget.submission!;
      final media = OfflineMediaStore();
      Future<String?> saveImage(Uint8List? bytes, String name) async =>
          bytes == null ? null : media.save(bytes, _executionId, 'draft-$name');
      final photoPaths = <String, String>{};
      for (final entry in _photos.entries) {
        final path = await saveImage(entry.value, 'field-${entry.key}');
        if (path != null) photoPaths['${entry.key}'] = path;
      }
      final sampleDrafts = <Map<String, dynamic>>[];
      for (final sample in _airQualitySamples) {
        sampleDrafts.add({
          'clientKey': sample.clientKey,
          'textAnswers': sample.textAnswers.map((k, v) => MapEntry('$k', v)),
          'photoPath': await saveImage(
            sample.photo,
            'sample-${sample.clientKey}',
          ),
          'labUrl': sample.labUrl,
        });
      }
      await OfflineStore.instance.saveDraft(
        submission.session,
        _executionId,
        submission.orderId,
        {
          'startedAt': _startedAt.toUtc().toIso8601String(),
          'executionTeamSnapshot': _executionTeamSnapshot,
          'textAnswers': _textAnswers.map((k, v) => MapEntry('$k', v)),
          'ductRobotQuestionVersion': 2,
          'yesNoAnswers': _yesNoAnswers.map((k, v) => MapEntry('$k', v)),
          'photoPaths': photoPaths,
          'nonConformityDescriptions': _nonConformityDescriptions.map(
            (k, v) => MapEntry('$k', v),
          ),
          'confirmedEpis': _confirmedEpis.toList(),
          'signaturePath': await saveImage(_signature, 'signature'),
          'initialPhotoPath': await saveImage(_initialPhoto, 'initial'),
          'finalPhotoPath': await saveImage(_finalPhoto, 'final'),
          'airQualityRoomPhotoPath': await saveImage(
            _airQualityRoomPhoto,
            'room',
          ),
          'airQualitySamples': sampleDrafts,
          'notes': _notes,
          'workAtHeight': _workAtHeight,
          'startPosition': _startPosition?.toJson(),
          'robotEvidence': _robotEvidence == null
              ? null
              : {
                  'code': _robotEvidence!.code,
                  'uploadUrl': _robotEvidence!.uploadUrl,
                  'status': _robotEvidence!.status,
                  'emailStatus': _robotEvidence!.emailStatus,
                },
          'responsible': _responsibleRecord == null
              ? null
              : {
                  'status': _responsibleRecord!.statusValue,
                  'name': _responsibleRecord!.name,
                  'badge': _responsibleRecord!.badge,
                  'reason': _responsibleRecord!.reason,
                  'signaturePath': await saveImage(
                    _responsibleRecord!.signature,
                    'responsible-signature',
                  ),
                },
        },
      );
    } catch (_) {
      // Falha ao salvar um rascunho não interrompe o preenchimento.
    } finally {
      _savingDraft = false;
      if (_saveAgain) {
        _saveAgain = false;
        unawaited(_saveDraft());
      }
    }
  }

  Future<void> _restoreDraft() async {
    _restoringDraft = true;
    final submission = widget.submission!;
    final store = OfflineStore.instance;
    var draft = await store.loadDraft(submission.session, _executionId);
    if (!mounted) {
      _restoringDraft = false;
      return;
    }
    final media = OfflineMediaStore();
    if (draft == null) {
      final queued = await store.loadOutboxRecord(
        submission.session,
        _executionId,
      );
      if (queued != null) draft = await _draftFromQueuedRecord(queued, media);
    }
    if (draft == null) {
      _restoringDraft = false;
      return;
    }
    final restoredDraft = draft;
    Future<Uint8List?> loadImage(dynamic path) async =>
        path == null ? null : media.read(path.toString());
    final restoredPhotos = <int, Uint8List>{};
    for (final entry in (restoredDraft['photoPaths'] as Map? ?? {}).entries) {
      final id = int.tryParse(entry.key.toString());
      if (id != null) {
        restoredPhotos[id] = await media.read(entry.value.toString());
      }
    }
    final restoredSignature = await loadImage(restoredDraft['signaturePath']);
    final restoredInitial = await loadImage(restoredDraft['initialPhotoPath']);
    final restoredFinal = await loadImage(restoredDraft['finalPhotoPath']);
    final restoredRoom = await loadImage(
      restoredDraft['airQualityRoomPhotoPath'],
    );
    final restoredSamples = <AirQualitySampleDraft>[];
    for (final item
        in (restoredDraft['airQualitySamples'] as List? ?? const [])
            .whereType<Map>()) {
      final sample = AirQualitySampleDraft(
        clientKey: item['clientKey'].toString(),
      );
      for (final answer in (item['textAnswers'] as Map? ?? {}).entries) {
        final id = int.tryParse(answer.key.toString());
        if (id != null) sample.textAnswers[id] = answer.value.toString();
      }
      sample.photo = await loadImage(item['photoPath']);
      sample.labUrl = item['labUrl']?.toString();
      restoredSamples.add(sample);
    }
    final responsibleDraft = restoredDraft['responsible'] as Map?;
    final responsibleSignature = await loadImage(
      responsibleDraft?['signaturePath'],
    );
    final gpsDraft = restoredDraft['startPosition'];
    final restoredTeamSnapshot = restoredDraft['executionTeamSnapshot'];
    final robotDraft = restoredDraft['robotEvidence'] as Map?;
    setState(() {
      _startedAt =
          DateTime.tryParse(restoredDraft['startedAt']?.toString() ?? '') ??
          _startedAt;
      if (restoredTeamSnapshot is Map) {
        _executionTeamSnapshot = Map<String, dynamic>.from(
          restoredTeamSnapshot,
        );
      }
      for (final entry
          in (restoredDraft['textAnswers'] as Map? ?? {}).entries) {
        final id = int.tryParse(entry.key.toString());
        if (id != null) _textAnswers[id] = entry.value.toString();
      }
      for (final entry
          in (restoredDraft['yesNoAnswers'] as Map? ?? {}).entries) {
        final id = int.tryParse(entry.key.toString());
        if (id != null && entry.value is bool) {
          _yesNoAnswers[id] =
              _isDuctService &&
                  id == _robotField?.id &&
                  restoredDraft['ductRobotQuestionVersion'] != 2
              ? !(entry.value as bool)
              : entry.value as bool;
        }
      }
      _photos.addAll(restoredPhotos);
      for (final entry
          in (restoredDraft['nonConformityDescriptions'] as Map? ?? {})
              .entries) {
        final id = int.tryParse(entry.key.toString());
        if (id != null && !(_isDuctService && id == _robotField?.id)) {
          _nonConformityDescriptions[id] = entry.value.toString();
        }
      }
      _confirmedEpis.addAll(
        (restoredDraft['confirmedEpis'] as List? ?? []).map(
          (e) => e.toString(),
        ),
      );
      _signature = restoredSignature;
      _initialPhoto = restoredInitial;
      _finalPhoto = restoredFinal;
      _airQualityRoomPhoto = restoredRoom;
      if (restoredSamples.isNotEmpty) {
        _airQualitySamples
          ..clear()
          ..addAll(restoredSamples);
      }
      _notes = restoredDraft['notes']?.toString() ?? '';
      _workAtHeight = restoredDraft['workAtHeight'] == true;
      if (gpsDraft is Map) _startPosition = Position.fromMap(gpsDraft);
      if (robotDraft != null) {
        _robotEvidence = RobotEvidenceSession(
          code: robotDraft['code']?.toString() ?? '',
          uploadUrl: robotDraft['uploadUrl']?.toString() ?? '',
          status: robotDraft['status']?.toString() ?? 'AGUARDANDO ARQUIVOS',
          emailStatus: robotDraft['emailStatus']?.toString() ?? 'pending',
        );
      }
      final responsible = responsibleDraft;
      if (responsible != null) {
        final status = switch (responsible['status']) {
          'refused' => ResponsibleSignatureStatus.refused,
          'absent' => ResponsibleSignatureStatus.absent,
          _ => ResponsibleSignatureStatus.signed,
        };
        _responsibleRecord = ResponsibleRecord(
          status: status,
          name: responsible['name']?.toString() ?? '',
          badge: responsible['badge']?.toString() ?? '',
          reason: responsible['reason']?.toString() ?? '',
          signature: responsibleSignature,
        );
      }
    });
    _restoringDraft = false;
    _prefillRoomQr();
  }

  void _prefillRoomQr() {
    final code = widget.submission?.roomQrCode?.trim();
    if (code == null || code.isEmpty) return;
    for (final field in _fields) {
      final label = field.label.toLowerCase();
      if (label.contains('qrcode') && label.contains('sala')) {
        _textAnswers[field.id] = code;
        return;
      }
    }
  }

  Future<Map<String, dynamic>> _draftFromQueuedRecord(
    Map<String, dynamic> record,
    OfflineMediaStore media,
  ) async {
    Future<String?> saveData(dynamic value, String name) async {
      if (value is! String || value.isEmpty) return null;
      return media.save(base64Decode(value), _executionId, 'draft-$name');
    }

    final textAnswers = <String, dynamic>{};
    final yesNoAnswers = <String, dynamic>{};
    final photoPaths = <String, String>{};
    final issues = <String, String>{};
    final answers = (record['checklistAnswers'] as List? ?? const [])
        .whereType<Map>();
    for (final answer in answers) {
      final id = int.tryParse(answer['fieldId']?.toString() ?? '');
      if (id == null) continue;
      ChecklistField? field;
      for (final candidate in _fields) {
        if (candidate.id == id) {
          field = candidate;
          break;
        }
      }
      final value = answer['value'];
      if (field?.fieldType == 'yes_no' && value is bool) {
        yesNoAnswers['$id'] =
            _isDuctService &&
                isRobotUseQuestion(field!.label) &&
                !isWithoutRobotQuestion(answer['label']?.toString() ?? '')
            ? !value
            : value;
      } else if (field?.fieldType == 'photo') {
        final path = await saveData(value, 'field-$id');
        if (path != null) photoPaths['$id'] = path;
      } else if (value != null) {
        textAnswers['$id'] = value.toString();
      }
      final issue = answer['nonConformity'];
      if (issue is Map &&
          issue['description'] != null &&
          !(_isDuctService && id == _robotField?.id)) {
        issues['$id'] = issue['description'].toString();
      }
    }

    String? initialPhotoPath;
    String? finalPhotoPath;
    String? roomPhotoPath;
    final samplePhotos = <String, String>{};
    for (final photo
        in (record['photos'] as List? ?? const []).whereType<Map>()) {
      final kind = photo['kind']?.toString() ?? '';
      final path = await saveData(photo['data'], kind);
      if (path == null) continue;
      if (kind == 'initial_equipment' || kind == 'dirty_filter') {
        initialPhotoPath = path;
      }
      if (kind == 'final_duct') finalPhotoPath = path;
      if (kind == 'air_quality_room') roomPhotoPath = path;
      if (kind.startsWith('air_quality_sample:')) {
        samplePhotos[kind.substring('air_quality_sample:'.length)] = path;
      }
    }
    final signaturePath = await saveData(record['signature'], 'signature');
    final samples = <Map<String, dynamic>>[];
    for (final item
        in (record['samples'] as List? ?? const []).whereType<Map>()) {
      final key = item['clientKey']?.toString() ?? '';
      samples.add({
        'clientKey': key,
        'textAnswers': {
          if (item['sampleId'] != null) '9': item['sampleId'].toString(),
          if (item['collectionPoint'] != null)
            '2': item['collectionPoint'].toString(),
        },
        'photoPath': samplePhotos[key],
        'labUrl': item['labUrl'],
      });
    }
    final responsible = record['responsible'] as Map?;
    final ppe = record['ppe'] as Map?;
    final gps = record['gps'] as Map?;
    return {
      'startedAt': record['startedAt'],
      'executionTeamSnapshot': record['executionTeamSnapshot'],
      'textAnswers': textAnswers,
      'ductRobotQuestionVersion': 2,
      'yesNoAnswers': yesNoAnswers,
      'photoPaths': photoPaths,
      'nonConformityDescriptions': issues,
      'confirmedEpis': ppe?['confirmed'] ?? const [],
      'signaturePath': signaturePath,
      'initialPhotoPath': initialPhotoPath,
      'finalPhotoPath': finalPhotoPath,
      'airQualityRoomPhotoPath': roomPhotoPath,
      'airQualitySamples': samples,
      'notes': record['notes'] ?? '',
      'workAtHeight': ppe?['workAtHeight'] == true,
      if (gps != null)
        'startPosition': {
          'latitude': gps['latitude'],
          'longitude': gps['longitude'],
          'accuracy': gps['accuracyMeters'],
          'timestamp': gps['capturedAt'] == null
              ? null
              : DateTime.tryParse(
                  gps['capturedAt'].toString(),
                )?.millisecondsSinceEpoch,
        },
      'responsible': responsible == null
          ? null
          : {
              'status': responsible['status'],
              'name': responsible['name'],
              'badge': responsible['badge'],
              'reason': responsible['reason'],
              'signaturePath': signaturePath,
            },
      'robotEvidence': record['robotEvidenceSessionCode'] == null
          ? null
          : {
              'code': record['robotEvidenceSessionCode'],
              'uploadUrl': record['robotEvidenceUploadUrl'] ?? '',
              'status': 'AGUARDANDO ARQUIVOS',
              'emailStatus': record['robotEvidenceEmailStatus'] ?? 'pending',
            },
    };
  }

  List<ChecklistField> get _fields {
    final fields = widget.checklist?.fields ?? const <ChecklistField>[];
    if (_isFilterService) {
      return fields.where((field) => field.fieldType != 'signature').toList();
    }
    if (!_isDuctService) return fields;
    return fields.map((field) {
      final label = field.label.toLowerCase();
      final replacement = isRobotUseQuestion(field.label)
          ? ductWithoutRobotQuestion
          : label.contains('danos no isolamento')
          ? 'Isolamento dos dutos em bom estado?'
          : label.contains('umidade ou mofo identificados')
          ? 'Dutos limpos, sem mofo ou umidade?'
          : null;
      if (replacement == null) return field;
      return ChecklistField(
        id: field.id,
        label: replacement,
        fieldType: field.fieldType,
        required: field.required,
        minValue: field.minValue,
        maxValue: field.maxValue,
        unit: field.unit,
        helpText: isRobotUseQuestion(field.label)
            ? 'Sim: sem uso do robo. Nao: envie fotos ou video pelo link para concluir.'
            : field.helpText,
      );
    }).toList();
  }

  bool get _hasChecklist => widget.checklist != null;
  bool get _isFilterService =>
      widget.submission?.serviceType == 'filter_cleaning' ||
      widget.checklist?.serviceType == 'filter_cleaning';
  bool get _isDuctService => widget.checklist?.serviceType == 'duct';
  bool get _isMovementService => widget.checklist?.serviceType == 'movement';
  bool get _isPressureService => widget.checklist?.serviceType == 'pressure';
  bool get _isCorrectiveService =>
      widget.checklist?.serviceType == 'corrective';
  bool get _isAirQualityService =>
      widget.checklist?.serviceType == 'air_quality';
  bool get _isPreventiveService =>
      widget.checklist?.serviceType == 'hygienization' ||
      widget.checklist?.serviceType == 'condenser_cleaning';
  ChecklistField? get _robotField => _fields.cast<ChecklistField?>().firstWhere(
    (field) => field != null && isRobotUseQuestion(field.label),
    orElse: () => null,
  );
  bool get _robotWasUsed =>
      _robotField != null &&
      robotEvidenceRequired(_robotField!.label, _yesNoAnswers[_robotField!.id]);

  // Todos os servicos usam o mesmo fluxo de evidencias; somente os campos do
  // checklist mudam conforme o tipo de servico.
  bool get _usesStandardEvidence => true;
  bool get _hasSignatureField =>
      _visibleFields.any((field) => field.fieldType == 'signature');
  bool get _requiresCycleSignature =>
      !_isFilterService && (widget.submission?.preventiveFinal ?? true);
  bool get _hasSectorSignature =>
      _responsibleRecord?.status == ResponsibleSignatureStatus.signed &&
      _responsibleRecord?.isComplete == true &&
      _signature != null;

  bool _requiresNonConformityReason(ChecklistField field) =>
      !(_isDuctService && isRobotUseQuestion(field.label)) &&
      !(_isCorrectiveService &&
          field.label.toLowerCase().contains('peças trocadas'));

  String get _serviceTitle {
    if (_isFilterService) return 'Limpeza de filtros';
    return switch (widget.checklist?.serviceType) {
      'hygienization' => 'Higienização',
      'condenser_cleaning' => 'Limpeza de condensadora',
      'corrective' => 'Manutenção corretiva',
      'movement' => 'Movimentação',
      'pressure' => 'Pressão',
      'air_quality' => 'Qualidade do Ar Interior',
      _ => 'Checklist PMOC',
    };
  }

  @override
  Widget build(BuildContext context) {
    final completed = _allRequiredAnswered();
    final answered = _visibleFields.where(_isAnswered).length;
    final nonConformities = _nonConformityDescriptions.length;
    return Scaffold(
      backgroundColor: _usesStandardEvidence ? Colors.white : null,
      appBar: AppBar(
        backgroundColor: _usesStandardEvidence ? Colors.white : null,
        foregroundColor: _usesStandardEvidence ? Colors.black : null,
        title: Text(
          _serviceTitle,
          style: _isAirQualityService
              ? const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)
              : null,
        ),
        actions: [
          if (_usesStandardEvidence)
            const Padding(
              padding: EdgeInsets.only(right: 16),
              child: Icon(Icons.filter_alt_outlined),
            ),
        ],
      ),
      body: Theme(
        data: Theme.of(context).copyWith(
          colorScheme: const ColorScheme.light(
            primary: Colors.black,
            onPrimary: Colors.white,
            secondary: Colors.black,
            onSecondary: Colors.white,
            surface: Colors.white,
            onSurface: Colors.black,
          ),
          dividerColor: Colors.black54,
        ),
        child: Form(
          key: _formKey,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              if (_usesStandardEvidence) _filterHeader(answered),
              if (_usesStandardEvidence) _filterStartEvidenceBlock(),
              if (_usesStandardEvidence && !_isAirQualityService)
                _filterSafetyBlock(),
              if (_isAirQualityService)
                ..._buildAirQualityBody()
              else ...[
                Text(
                  'Itens do checklist',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
              ],
              if (!_hasChecklist)
                Card(
                  child: const Padding(
                    padding: EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Icon(Icons.info_outline),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Nenhum checklist definido para este tipo de serviço. '
                            'Conclua registrando a foto do equipamento.',
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              else if (!_isAirQualityService)
                ..._buildFields(),
              if (_isAirQualityService) _airQualityLabBlock(),
              if (_isAirQualityService) _airQualityResponsibleBlock(),
              if (_isDuctService) _ductFinalEvidenceBlock(),
              if (_isDuctService && _robotWasUsed) _robotEvidenceBlock(),
              if (_usesStandardEvidence &&
                  !_isAirQualityService &&
                  !_hasSignatureField &&
                  _requiresCycleSignature)
                _responsibleRecordField(),
              if (!_isAirQualityService) ...[
                const SizedBox(height: 16),
                Text(
                  'Observações',
                  style: Theme.of(
                    context,
                  ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                TextFormField(
                  key: const ValueKey('checklist_notes'),
                  maxLines: 3,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    hintText: 'Registre anomalias encontradas.',
                    border: OutlineInputBorder(),
                  ),
                  onSaved: (value) {
                    if (value != null && value.trim().isNotEmpty) {
                      _notes = value.trim();
                    }
                  },
                ),
                const SizedBox(height: 20),
                if (!completed && _fields.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Responda todos os itens obrigatórios para concluir.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
      bottomNavigationBar: _usesStandardEvidence
          ? _filterBottomBar(completed, answered, nonConformities)
          : null,
    );
  }

  Widget _filterHeader(int answered) {
    if (_isAirQualityService) return _airQualityHeader(answered);
    final progress = _fields.isEmpty ? 0.0 : answered / _fields.length;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'EXECUCAO DO SERVICO',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w900,
              letterSpacing: .5,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            widget.service.equipment,
            style: const TextStyle(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
          Text(
            '${widget.service.id} · ${widget.service.location}',
            style: const TextStyle(color: Colors.white70),
          ),
          const SizedBox(height: 16),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 8,
              backgroundColor: Colors.white24,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '$answered de ${_fields.length} itens respondidos',
            style: const TextStyle(color: Colors.white70),
          ),
        ],
      ),
    );
  }

  List<Widget> _buildAirQualityBody() {
    final fields = _visibleFields;
    final identification = fields.take(3).toList();
    final measurements = fields.skip(3).take(5).toList();
    return [
      _airQualitySection('IDENTIFICAÇÃO DA COLETA', identification),
      _airQualitySection('MEDIÇÕES AMBIENTAIS', measurements),
    ];
  }

  Widget _airQualitySection(String title, List<ChecklistField> fields) {
    return Card(
      margin: const EdgeInsets.only(top: 10),
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontWeight: FontWeight.w900)),
            const SizedBox(height: 8),
            for (var index = 0; index < fields.length; index += 2) ...[
              if (index + 1 < fields.length)
                Row(
                  children: [
                    Expanded(child: _airQualityField(fields[index])),
                    const SizedBox(width: 8),
                    Expanded(child: _airQualityField(fields[index + 1])),
                  ],
                )
              else
                _airQualityField(fields[index]),
              const SizedBox(height: 8),
            ],
          ],
        ),
      ),
    );
  }

  Widget _airQualityField(ChecklistField field) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          _airQualityDisplayLabel(field),
          style: const TextStyle(fontSize: 12),
        ),
        const SizedBox(height: 4),
        _fieldControl(field),
      ],
    );
  }

  String _airQualityDisplayLabel(ChecklistField field) {
    final label = field.label.toLowerCase();
    if (_isAirQualityService &&
        label.contains('sala') &&
        (label.contains('fuel') || label.contains('qrcode'))) {
      return 'Código QRCODE/Sala';
    }
    return field.label;
  }

  Widget _airQualityHeader(int answered) {
    final progress = _fields.isEmpty ? 0.0 : answered / _fields.length;
    return Container(
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 9),
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(6),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'EXECUÇÃO DO SERVIÇO',
            style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 2),
          const Text(
            'Qualidade do Ar Interior',
            style: TextStyle(color: Colors.white, fontSize: 12),
          ),
          const SizedBox(height: 5),
          Row(
            children: [
              Expanded(
                child: Text(
                  '$answered de ${_fields.length} itens respondidos',
                  style: const TextStyle(color: Colors.white70, fontSize: 12),
                ),
              ),
              Text(
                '${(progress * 100).round()}%',
                style: const TextStyle(color: Colors.white, fontSize: 12),
              ),
            ],
          ),
          const SizedBox(height: 4),
          ClipRRect(
            borderRadius: BorderRadius.circular(5),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 6,
              backgroundColor: Colors.white24,
              color: Colors.white,
            ),
          ),
        ],
      ),
    );
  }

  Widget _filterSafetyBlock() {
    final required = requiredPpeForFilter(workAtHeight: _workAtHeight);
    final complete = allRequiredPpeConfirmed(
      workAtHeight: _workAtHeight,
      confirmed: _confirmedEpis,
    );
    const icons = <String, IconData>{
      'Oculos de protecao': Icons.visibility_outlined,
      'Luvas de protecao': Icons.back_hand_outlined,
      'Calcado de seguranca': Icons.hiking_outlined,
      'Mascara de protecao': Icons.masks_outlined,
      'Cinturao tipo paraquedista': Icons.health_and_safety_outlined,
      'Talabarte ou linha de vida': Icons.construction_outlined,
    };
    return Card(
      margin: const EdgeInsets.only(top: 16, bottom: 8),
      color: Colors.white,
      shape: RoundedRectangleBorder(
        side: const BorderSide(color: Colors.black, width: 1.5),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'SEGURANCA E EPIs',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 4),
            const Text('Marque cada EPI que esta sendo utilizado.'),
            const SizedBox(height: 8),
            for (final epi in required)
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                dense: true,
                value: _confirmedEpis.contains(epi),
                activeColor: Colors.black,
                checkColor: Colors.white,
                secondary: Icon(icons[epi], color: Colors.black),
                title: Text(
                  epi,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _confirmedEpis.add(epi);
                  } else {
                    _confirmedEpis.remove(epi);
                  }
                }),
              ),
            const Divider(color: Colors.black54),
            const Text(
              'O servico sera executado acima de 2 metros ou com risco de queda?',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            SwitchListTile.adaptive(
              contentPadding: EdgeInsets.zero,
              title: Text(
                _workAtHeight
                    ? 'Sim: protecao contra queda obrigatoria'
                    : 'Nao',
              ),
              value: _workAtHeight,
              activeThumbColor: Colors.black,
              onChanged: (value) => setState(() {
                _workAtHeight = value;
                if (!value) {
                  _confirmedEpis.removeAll(workAtHeightPpeItems);
                }
              }),
            ),
            Text(
              complete
                  ? 'EPIs confirmados.'
                  : 'Confirme todos os EPIs para liberar a finalizacao.',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
          ],
        ),
      ),
    );
  }

  Widget _filterStartEvidenceBlock() {
    if (_isAirQualityService) return _airQualityStartEvidenceBlock();
    final startedAt = _formatDateTime(_startedAt);
    final gpsReady = _startPosition != null;
    return Card(
      margin: const EdgeInsets.only(top: 16, bottom: 8),
      color: Colors.white,
      shape: RoundedRectangleBorder(
        side: const BorderSide(color: Colors.black, width: 1.5),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'INICIO DO SERVICO',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 4),
            const Text('Registre as evidencias antes de iniciar o servico.'),
            const SizedBox(height: 12),
            if (!_isPreventiveService &&
                !_isAirQualityService &&
                _initialPhoto != null) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: Image.memory(
                  _initialPhoto!,
                  height: 150,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(height: 8),
            ],
            if (!_isPreventiveService && !_isAirQualityService)
              OutlinedButton.icon(
                onPressed: _captureInitialPhoto,
                icon: Icon(
                  _initialPhoto == null
                      ? Icons.camera_alt_outlined
                      : Icons.refresh,
                ),
                label: Text(
                  _initialPhoto == null
                      ? _initialPhotoLabel
                      : 'Tirar novamente $_initialPhotoLabel',
                ),
              ),
            if (_isDuctService &&
                _finalPhoto != null &&
                _finalPhoto == null) ...[
              const SizedBox(height: 12),
              if (_finalPhoto != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.memory(
                    _finalPhoto!,
                    height: 150,
                    width: double.infinity,
                    fit: BoxFit.cover,
                  ),
                ),
              OutlinedButton.icon(
                onPressed: _captureFinalPhoto,
                icon: Icon(
                  _finalPhoto == null
                      ? Icons.camera_alt_outlined
                      : Icons.refresh,
                ),
                label: Text(
                  _finalPhoto == null
                      ? 'Tirar foto final após a limpeza'
                      : 'Tirar novamente foto final',
                ),
              ),
              if (_finalPhoto == null)
                const Text(
                  'Foto final após a limpeza obrigatória.',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
            ],
            if (!_isPreventiveService &&
                !_isAirQualityService &&
                _initialPhoto == null)
              Padding(
                padding: EdgeInsets.only(top: 4),
                child: Text(
                  _isFilterService
                      ? 'Foto do filtro sujo obrigatoria.'
                      : _isPressureService
                      ? 'Foto do local obrigatoria.'
                      : 'Foto inicial do equipamento obrigatoria.',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
              ),
            const Divider(color: Colors.black54, height: 24),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.schedule, color: Colors.black),
              title: const Text('Data e hora de inicio'),
              subtitle: Text(startedAt),
            ),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(
                Icons.location_on_outlined,
                color: Colors.black,
              ),
              title: const Text('Localizacao GPS'),
              subtitle: Text(
                gpsReady
                    ? '${_startPosition!.latitude.toStringAsFixed(6)}, ${_startPosition!.longitude.toStringAsFixed(6)}'
                    : _gpsError ?? 'Capturando localizacao...',
              ),
              trailing: _capturingGps
                  ? const SizedBox(
                      height: 20,
                      width: 20,
                      child: CircularProgressIndicator(
                        color: Colors.black,
                        strokeWidth: 2,
                      ),
                    )
                  : IconButton(
                      tooltip: 'Atualizar GPS',
                      onPressed: _captureStartGps,
                      icon: const Icon(Icons.refresh),
                    ),
            ),
            if (!gpsReady && !_capturingGps)
              const Text(
                'Ative o GPS e permita a localizacao para continuar.',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
          ],
        ),
      ),
    );
  }

  Widget _airQualityStartEvidenceBlock() {
    final gpsText = _startPosition == null
        ? _gpsError ?? 'Capturando localização...'
        : '${_startPosition!.latitude.toStringAsFixed(4)}, ${_startPosition!.longitude.toStringAsFixed(4)}';
    return Card(
      margin: const EdgeInsets.only(top: 10),
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'INÍCIO DA COLETA',
              style: TextStyle(fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 2),
            const Text(
              'Registre as evidências antes de iniciar a coleta.',
              style: TextStyle(fontSize: 12, color: Colors.black54),
            ),
            const SizedBox(height: 10),
            if (_airQualityRoomPhoto != null) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: Image.memory(
                  _airQualityRoomPhoto!,
                  height: 150,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(height: 8),
            ],
            OutlinedButton.icon(
              onPressed: _captureAirQualityRoomPhoto,
              icon: Icon(
                _airQualityRoomPhoto == null
                    ? Icons.camera_alt_outlined
                    : Icons.refresh,
              ),
              label: Text(
                _airQualityRoomPhoto == null
                    ? 'Tirar foto da sala'
                    : 'Tirar novamente foto da sala',
              ),
            ),
            if (_airQualityRoomPhoto == null)
              const Text(
                'Foto da sala obrigatÃ³ria para iniciar a coleta.',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: _airQualityReadOnlyField(
                    label: 'Data e hora de início',
                    icon: Icons.calendar_today_outlined,
                    value: _formatDateTime(_startedAt),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _airQualityReadOnlyField(
                    label: 'Localização GPS',
                    icon: Icons.location_on_outlined,
                    value: gpsText,
                    action: _capturingGps
                        ? const SizedBox(
                            height: 18,
                            width: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : IconButton(
                            tooltip: 'Atualizar GPS',
                            onPressed: _captureStartGps,
                            icon: const Icon(Icons.refresh),
                          ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _airQualityReadOnlyField({
    required String label,
    required IconData icon,
    required String value,
    Widget? action,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 12)),
        const SizedBox(height: 4),
        Container(
          height: 42,
          padding: const EdgeInsets.only(left: 10),
          decoration: BoxDecoration(
            border: Border.all(color: Colors.black26),
            borderRadius: BorderRadius.circular(6),
          ),
          child: Row(
            children: [
              Icon(icon, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  value,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              if (action != null) action,
            ],
          ),
        ),
      ],
    );
  }

  String _formatDateTime(DateTime value) {
    String pad(int number) => number.toString().padLeft(2, '0');
    return '${pad(value.day)}/${pad(value.month)}/${value.year} ${pad(value.hour)}:${pad(value.minute)}';
  }

  String get _initialPhotoLabel => _isFilterService
      ? 'Tirar foto do filtro sujo'
      : _isDuctService
      ? 'Tirar foto inicial do duto, acesso ou grelha'
      : _isPressureService
      ? 'Tirar foto do local'
      : 'Tirar foto inicial do equipamento';

  Future<void> _captureInitialPhoto() async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no maximo 5 MB.')),
      );
      return;
    }
    setState(() => _initialPhoto = bytes);
  }

  Future<void> _captureAirQualityRoomPhoto() async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no maximo 5 MB.')),
      );
      return;
    }
    setState(() => _airQualityRoomPhoto = bytes);
  }

  Future<void> _captureFinalPhoto() async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no maximo 5 MB.')),
      );
      return;
    }
    setState(() => _finalPhoto = bytes);
  }

  Future<void> _captureStartGps() async {
    setState(() {
      _capturingGps = true;
      _gpsError = null;
    });
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw StateError('GPS desativado.');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw StateError('Permissao de localizacao negada.');
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
        ),
      );
      if (mounted) setState(() => _startPosition = position);
    } catch (error) {
      if (mounted) {
        setState(
          () => _gpsError = error.toString().replaceFirst('Bad state: ', ''),
        );
      }
    } finally {
      if (mounted) setState(() => _capturingGps = false);
    }
  }

  List<Widget> _buildFields() {
    if (!_usesStandardEvidence) {
      return [
        for (final field in _fields) ...[
          _fieldCard(field),
          const SizedBox(height: 12),
        ],
      ];
    }
    final output = <Widget>[];
    const sections = [
      'SEGURANÇA',
      'LIMPEZA E CONSERVAÇÃO',
      'REINSTALAÇÃO E FUNCIONAMENTO',
    ];
    for (var index = 0; index < _visibleFields.length; index++) {
      if (index == -1) {
        output.add(
          Padding(
            padding: const EdgeInsets.only(top: 12, bottom: 8),
            child: Text(
              sections[index == 0
                  ? 0
                  : index == 2
                  ? 1
                  : 2],
              style: Theme.of(context).textTheme.labelLarge?.copyWith(
                color: Colors.black,
                fontWeight: FontWeight.w900,
                letterSpacing: 1,
              ),
            ),
          ),
        );
      }
      output.add(_fieldCard(_visibleFields[index]));
      output.add(const SizedBox(height: 10));
    }
    return output;
  }

  List<ChecklistField> get _visibleFields =>
      _fields.where(_isFieldVisible).toList();

  bool _isFieldVisible(ChecklistField field) {
    final label = field.label.toLowerCase();
    if (label.contains('quais') &&
        label.contains('pe') &&
        label.contains('troc')) {
      return _yesNoAnswerFor('trocadas') == true;
    }
    if (label.contains('metros de isolamento')) {
      return _yesNoAnswerFor('isolamento') == false;
    }
    return true;
  }

  bool? _yesNoAnswerFor(String text) {
    for (final field in _fields) {
      if (field.label.toLowerCase().contains(text)) {
        return _yesNoAnswers[field.id];
      }
    }
    return null;
  }

  bool _isFieldRequired(ChecklistField field) {
    final label = field.label.toLowerCase();
    if (label.contains('quais') &&
        label.contains('pe') &&
        label.contains('troc')) {
      return _yesNoAnswerFor('trocadas') == true;
    }
    if (label.contains('metros de isolamento')) {
      return _yesNoAnswerFor('isolamento') == false;
    }
    return field.required;
  }

  FocusNode _focusNodeFor(ChecklistField field) =>
      _fieldFocusNodes.putIfAbsent(field.id, FocusNode.new);

  void _focusNextField(int fieldId) {
    final index = _visibleFields.indexWhere((field) => field.id == fieldId);
    if (index >= 0 && index + 1 < _visibleFields.length) {
      FocusScope.of(
        context,
      ).requestFocus(_focusNodeFor(_visibleFields[index + 1]));
    } else {
      FocusScope.of(context).unfocus();
    }
  }

  Widget _filterBottomBar(bool completed, int answered, int nonConformities) {
    final pendingItems = _pendingChecklistItems();
    final pendingCount = _isAirQualityService
        ? _fields.length - answered
        : pendingItems.length;
    return SafeArea(
      child: Container(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
        decoration: BoxDecoration(
          color: Colors.white,
          boxShadow: const [BoxShadow(blurRadius: 12, color: Colors.black12)],
        ),
        child: Row(
          children: [
            Expanded(
              child: completed
                  ? Text(
                      '$nonConformities não conformidade(s) registrada(s)',
                      style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    )
                  : _isAirQualityService
                  ? Text(
                      'Itens pendentes: $pendingCount',
                      style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    )
                  : Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Itens pendentes: $pendingCount',
                          style: Theme.of(context).textTheme.labelLarge
                              ?.copyWith(fontWeight: FontWeight.w700),
                        ),
                        if (pendingItems.isNotEmpty)
                          Text(
                            pendingItems.join(' · '),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        if (pendingItems.isNotEmpty)
                          TextButton(
                            onPressed: () => _showPendingItems(pendingItems),
                            style: TextButton.styleFrom(
                              padding: EdgeInsets.zero,
                              minimumSize: Size.zero,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                            child: const Text('Ver lista completa'),
                          ),
                      ],
                    ),
            ),
            FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: Colors.black,
                foregroundColor: Colors.white,
              ),
              onPressed: completed && !_submitting ? _completeChecklist : null,
              icon: _submitting
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.check),
              label: Text(_submitting ? 'Enviando...' : 'Finalizar servico'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showPendingItems(List<String> pendingItems) async {
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Pendências para finalizar'),
        content: SizedBox(
          width: double.maxFinite,
          child: ListView.separated(
            shrinkWrap: true,
            itemCount: pendingItems.length,
            separatorBuilder: (_, _) => const Divider(height: 1),
            itemBuilder: (_, index) => ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.warning_amber_outlined),
              title: Text(pendingItems[index]),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Fechar'),
          ),
        ],
      ),
    );
  }

  String _notes = '';

  Widget _fieldControl(ChecklistField field) {
    return switch (field.fieldType) {
      'yes_no' => _yesNoSelector(field),
      'text' => _textInput(field),
      'number' => _numberInput(field),
      'status' =>
        _isAirQualityService
            ? _airQualityStatusSelector(field)
            : _statusSelector(field),
      'photo' => _photoCapture(field),
      'signature' => _responsibleRecordField(),
      _ => const Text('Campo em fase de implementação.'),
    };
  }

  Widget _airQualityStatusSelector(ChecklistField field) {
    final options = _choiceOptionsFor(field);
    return DropdownButtonFormField<String>(
      initialValue: _textAnswers[field.id],
      isExpanded: true,
      decoration: InputDecoration(
        border: const OutlineInputBorder(),
        isDense: true,
        hintText: options.isEmpty ? null : options.first,
      ),
      items: options
          .map((option) => DropdownMenuItem(value: option, child: Text(option)))
          .toList(),
      onChanged: (value) => setState(() {
        if (value != null) _textAnswers[field.id] = value;
      }),
    );
  }

  Widget _fieldCard(ChecklistField field) {
    final helpText = field.helpText;
    final nonConformity = _nonConformityDescriptions[field.id];
    return Card(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        side: BorderSide(
          color: nonConformity != null ? Colors.black : Colors.black26,
        ),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    field.label,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                if (!_isFieldRequired(field))
                  Text(
                    'opcional',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
              ],
            ),
            if (helpText case final String text
                when text.isNotEmpty && !_usesStandardEvidence)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(text, style: Theme.of(context).textTheme.bodySmall),
              ),
            const SizedBox(height: 12),
            switch (field.fieldType) {
              'yes_no' => _yesNoSelector(field),
              'text' => _textInput(field),
              'number' => _numberInput(field),
              'status' => _statusSelector(field),
              'photo' => _photoCapture(field),
              'signature' => _responsibleRecordField(),
              _ => const Text('Campo em fase de implementação.'),
            },
            if (nonConformity != null)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: TextFormField(
                  key: ValueKey('nonconformity_${field.id}'),
                  initialValue: nonConformity,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Por que nao foi possivel cumprir?',
                    border: OutlineInputBorder(),
                  ),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Informe o motivo.'
                      : null,
                  onChanged: (value) =>
                      _nonConformityDescriptions[field.id] = value,
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _responsibleRecordField() {
    final record = _responsibleRecord;
    final label = switch (record?.status) {
      ResponsibleSignatureStatus.signed => 'Assinatura registrada',
      ResponsibleSignatureStatus.refused => 'Responsavel nao quis assinar',
      ResponsibleSignatureStatus.absent => 'Responsavel ausente',
      null => 'Registrar responsavel',
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        OutlinedButton.icon(
          onPressed: _openResponsibleRecord,
          icon: const Icon(Icons.draw_outlined),
          label: Text(label),
        ),
        if (record != null) ...[
          const SizedBox(height: 8),
          Text(
            record.status == ResponsibleSignatureStatus.absent
                ? 'Ausente: ${record.reason}'
                : '${record.name}${record.badge.isEmpty ? '' : ' · ${record.badge}'}',
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ],
      ],
    );
  }

  Widget _airQualityResponsibleBlock() => Card(
    color: Colors.white,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'Assinatura do encarregado',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          _responsibleRecordField(),
        ],
      ),
    ),
  );

  Future<void> _openResponsibleRecord() async {
    final record = await ResponsibleRecordDialog.show(
      context,
      initial: _responsibleRecord,
    );
    if (!mounted || record == null) return;
    setState(() {
      _responsibleRecord = record;
      _signature = record.signature;
    });
  }

  Widget _yesNoSelector(ChecklistField field) {
    final value = _yesNoAnswers[field.id];
    return SegmentedButton<bool>(
      segments: const [
        ButtonSegment(value: true, label: Text('Sim')),
        ButtonSegment(value: false, label: Text('Não')),
      ],
      selected: {if (value != null) value},
      emptySelectionAllowed: true,
      onSelectionChanged: (selection) async {
        if (selection.isEmpty) return;
        if (selection.first) {
          setState(() {
            _yesNoAnswers[field.id] = true;
            if (_isDuctService && isRobotUseQuestion(field.label)) {
              _robotEvidence = null;
            }
            _nonConformityDescriptions.remove(field.id);
          });
          return;
        }
        setState(() {
          _yesNoAnswers[field.id] = false;
          if (_requiresNonConformityReason(field)) {
            _nonConformityDescriptions.putIfAbsent(field.id, () => '');
          } else {
            _nonConformityDescriptions.remove(field.id);
          }
        });
        if (_isDuctService && field.id == _robotField?.id) {
          setState(() => _robotEvidence = null);
        }
      },
    );
  }

  Widget _ductFinalEvidenceBlock() => Card(
    color: const Color(0xFFF7FAF8),
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'FINALIZAÇÃO DO SERVIÇO',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 4),
          const Text(
            'Depois de responder a temperatura, registre a foto final da limpeza.',
          ),
          const SizedBox(height: 12),
          if (_finalPhoto != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.memory(
                _finalPhoto!,
                height: 150,
                width: double.infinity,
                fit: BoxFit.cover,
              ),
            ),
          OutlinedButton.icon(
            onPressed: _captureFinalPhoto,
            icon: Icon(
              _finalPhoto == null ? Icons.camera_alt_outlined : Icons.refresh,
            ),
            label: Text(
              _finalPhoto == null
                  ? 'Tirar foto final após a limpeza'
                  : 'Tirar novamente foto final',
            ),
          ),
          if (_finalPhoto == null)
            const Text(
              'Foto final após a limpeza obrigatória.',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
        ],
      ),
    ),
  );

  Widget _airQualityLabBlock() => _airQualitySamplesBlock();

  Widget _airQualitySamplesBlock() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (var index = 0; index < _airQualitySamples.length; index++)
        _airQualitySampleCard(_airQualitySamples[index], index),
      OutlinedButton.icon(
        onPressed: () => setState(() {
          _airQualitySampleSequence++;
          _airQualitySamples.add(
            AirQualitySampleDraft(
              clientKey: 'sample-$_airQualitySampleSequence',
            ),
          );
        }),
        icon: const Icon(Icons.add),
        label: const Text('Adicionar amostra'),
      ),
    ],
  );

  Widget _airQualitySampleCard(AirQualitySampleDraft sample, int index) => Card(
    color: Colors.white,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'AMOSTRA ${index + 1}',
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
              if (_airQualitySamples.length > 1)
                IconButton(
                  tooltip: 'Remover amostra',
                  onPressed: () => setState(() {
                    _airQualitySamples.remove(sample);
                  }),
                  icon: const Icon(Icons.delete_outline),
                ),
            ],
          ),
          TextFormField(
            key: ValueKey('${sample.clientKey}-id'),
            initialValue: sample.textAnswers[9],
            decoration: const InputDecoration(
              labelText: 'ID da amostra microbiolÃ³gica',
              border: OutlineInputBorder(),
              isDense: true,
            ),
            onChanged: (value) => sample.textAnswers[9] = value,
          ),
          const SizedBox(height: 8),
          if (sample.photo != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: Image.memory(
                sample.photo!,
                height: 140,
                fit: BoxFit.cover,
              ),
            ),
          OutlinedButton.icon(
            onPressed: () => _captureAirQualitySamplePhoto(sample),
            icon: Icon(
              sample.photo == null ? Icons.camera_alt_outlined : Icons.refresh,
            ),
            label: Text(
              sample.photo == null
                  ? 'Foto da coleta'
                  : 'Tirar novamente foto da coleta',
            ),
          ),
          if (sample.labUrl != null) ...[
            SelectableText(sample.labUrl!),
            OutlinedButton.icon(
              onPressed: () => _copyAirQualityLabLink(sample.labUrl!),
              icon: const Icon(Icons.copy_outlined),
              label: const Text('Copiar link'),
            ),
          ] else
            OutlinedButton.icon(
              onPressed: sample.isComplete
                  ? () => _createAirQualitySampleLabLink(sample)
                  : null,
              icon: const Icon(Icons.qr_code_2),
              label: const Text('Gerar link do laboratÃ³rio'),
            ),
        ],
      ),
    ),
  );

  Future<void> _copyAirQualityLabLink(String url) async {
    await Clipboard.setData(ClipboardData(text: url));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Link do laboratório copiado.')),
    );
  }

  // Kept temporarily for compatibility with the previous single-sample flow.
  // ignore: unused_element
  Widget _legacyAirQualityLabBlock() => Card(
    color: Colors.white,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            'AMOSTRA E LABORATÓRIO',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 8),
          for (final field in _visibleFields.skip(8).take(2)) ...[
            _airQualityField(field),
            const SizedBox(height: 8),
          ],
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            children: [
              const Text('Status da amostra', style: TextStyle(fontSize: 12)),
              Chip(
                backgroundColor: const Color(0xFFFFE2C7),
                side: BorderSide.none,
                visualDensity: VisualDensity.compact,
                label: Text(
                  _airQualityLabUrl == null
                      ? 'Aguardando laudo'
                      : 'Link gerado — aguardando laudo',
                  style: const TextStyle(color: Color(0xFFB24A00)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          if (_airQualityLabUrl != null) ...[
            SelectableText(_airQualityLabUrl!),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () async {
                await Clipboard.setData(
                  ClipboardData(text: _airQualityLabUrl!),
                );
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Link do laboratório copiado.'),
                    ),
                  );
                }
              },
              icon: const Icon(Icons.copy),
              label: const Text('Copiar link do laboratório'),
            ),
          ] else
            OutlinedButton.icon(
              onPressed: _creatingAirQualityLabLink
                  ? null
                  : _createAirQualityLabLink,
              icon: _creatingAirQualityLabLink
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.qr_code_2),
              label: Text(
                _creatingAirQualityLabLink
                    ? 'Gerando link...'
                    : 'Gerar link do laboratório',
              ),
            ),
        ],
      ),
    ),
  );

  Future<void> _createAirQualityLabLink() async {
    final submission = widget.submission;
    final equipmentId = submission?.equipmentId;
    final roomEvaluationId = submission?.roomEvaluationId;
    if (submission == null ||
        (equipmentId == null && roomEvaluationId == null)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('A amostra precisa estar vinculada a uma ordem.'),
        ),
      );
      return;
    }
    final sampleField = _fields.cast<ChecklistField?>().firstWhere(
      (field) => field != null && field.label == 'ID da amostra microbiológica',
      orElse: () => null,
    );
    final sampleId = sampleField == null
        ? null
        : _textAnswers[sampleField.id]?.trim();
    setState(() => _creatingAirQualityLabLink = true);
    try {
      final url = await submission.api.createAirQualityLabLink(
        token: submission.session.token,
        orderId: submission.orderId,
        equipmentId: equipmentId,
        roomEvaluationId: roomEvaluationId,
        sampleId: sampleId,
      );
      if (!mounted) return;
      setState(() {
        _airQualityLabUrl = url;
        _creatingAirQualityLabLink = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _creatingAirQualityLabLink = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Não foi possível gerar o link: $error')),
      );
    }
  }

  Future<void> _captureAirQualitySamplePhoto(
    AirQualitySampleDraft sample,
  ) async {
    final picked = await _picker.pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no maximo 5 MB.')),
      );
      return;
    }
    setState(() => sample.photo = bytes);
  }

  Future<void> _createAirQualitySampleLabLink(
    AirQualitySampleDraft sample,
  ) async {
    final submission = widget.submission;
    final equipmentId = submission?.equipmentId;
    final roomEvaluationId = submission?.roomEvaluationId;
    if (submission == null ||
        (equipmentId == null && roomEvaluationId == null)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('A amostra precisa estar vinculada a uma ordem.'),
        ),
      );
      return;
    }
    try {
      final url = await submission.api.createAirQualityLabLink(
        token: submission.session.token,
        orderId: submission.orderId,
        equipmentId: equipmentId,
        roomEvaluationId: roomEvaluationId,
        sampleId: sample.textAnswers[9],
        sampleKey: sample.clientKey,
      );
      if (mounted) setState(() => sample.labUrl = url);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('NÃ£o foi possÃ­vel gerar o link: $error')),
        );
      }
    }
  }

  Widget _robotEvidenceBlock() {
    final session = _robotEvidence;
    return Card(
      color: const Color(0xFFF1F8F4),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Evidências do robô',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            if (session == null)
              const Text(
                'Ao salvar, o link será enviado ao e-mail da empresa quando houver internet.',
              )
            else ...[
              Text('Sessão: ${session.code}'),
              const SizedBox(height: 4),
              SelectableText(session.uploadUrl),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: () async {
                  await Clipboard.setData(
                    ClipboardData(text: session.uploadUrl),
                  );
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Link copiado.')),
                    );
                  }
                },
                icon: const Icon(Icons.copy),
                label: const Text('Copiar link'),
              ),
              FilledButton.icon(
                onPressed: () => _showRobotEvidenceStatus(session),
                icon: const Icon(Icons.link),
                label: const Text('Atualizar status'),
              ),
              Text(
                session.emailStatus == 'sent'
                    ? 'Link enviado ao e-mail da empresa.'
                    : 'Envio ao e-mail da empresa pendente.',
              ),
              Text('Status: ${session.status}'),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _showRobotEvidenceStatus(RobotEvidenceSession session) async {
    final submission = widget.submission;
    if (submission == null) return;
    try {
      final response = await submission.api.fetchRobotEvidenceSession(
        token: submission.session.token,
        code: session.code,
      );
      if (mounted) setState(() => _robotEvidence = response);
    } catch (_) {}
  }

  Widget _textInput(ChecklistField field) {
    final controller = _textControllers.putIfAbsent(
      field.id,
      () => TextEditingController(text: _textAnswers[field.id]),
    );
    return TextFormField(
      key: ValueKey('field_${field.id}'),
      controller: controller,
      focusNode: _focusNodeFor(field),
      textCapitalization: TextCapitalization.sentences,
      textInputAction: TextInputAction.next,
      decoration: InputDecoration(
        border: const OutlineInputBorder(),
        isDense: true,
        hintText: _airQualityHint(field),
      ),
      validator: (value) {
        if (_isFieldRequired(field) &&
            (value == null || value.trim().isEmpty)) {
          return 'Campo obrigatório.';
        }
        return null;
      },
      onChanged: (value) => _textAnswers[field.id] = value,
      onFieldSubmitted: (_) => _focusNextField(field.id),
    );
  }

  Widget _numberInput(ChecklistField field) {
    final displayUnit = _unitFor(field);
    final unit = displayUnit == null ? '' : ' $displayUnit';
    return TextFormField(
      key: ValueKey('field_${field.id}'),
      controller: _textControllers.putIfAbsent(
        field.id,
        () => TextEditingController(text: _textAnswers[field.id]),
      ),
      focusNode: _focusNodeFor(field),
      keyboardType: const TextInputType.numberWithOptions(decimal: true),
      textInputAction: TextInputAction.next,
      inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9,.]'))],
      decoration: InputDecoration(
        border: const OutlineInputBorder(),
        isDense: true,
        hintText:
            _airQualityHint(field) ??
            (field.minValue != null && field.maxValue != null
                ? 'Entre ${field.minValue} e ${field.maxValue}$unit'
                : field.minValue != null
                ? 'Mínimo ${field.minValue}$unit'
                : field.maxValue != null
                ? 'Máximo ${field.maxValue}$unit'
                : null),
        suffixText: displayUnit,
      ),
      validator: (value) {
        final raw = value?.trim() ?? '';
        if (raw.isEmpty) {
          return _isFieldRequired(field) ? 'Campo obrigatório.' : null;
        }
        if (!isNumericMeasurement(raw)) return 'Informe apenas números.';
        final parsed = double.tryParse(raw.replaceAll(',', '.'));
        if (parsed == null) return 'Informe um número válido.';
        if (field.minValue != null && parsed < field.minValue!) {
          return 'Mínimo ${field.minValue}$unit.';
        }
        if (field.maxValue != null && parsed > field.maxValue!) {
          return 'Máximo ${field.maxValue}$unit.';
        }
        return null;
      },
      onChanged: (value) => _textAnswers[field.id] = value,
      onFieldSubmitted: (_) => _focusNextField(field.id),
    );
  }

  String? _unitFor(ChecklistField field) {
    if (field.fieldType == 'number' &&
        field.label.toLowerCase().contains('temperatura')) {
      return '\u00B0C';
    }
    return field.unit;
  }

  String? _airQualityHint(ChecklistField field) {
    if (!_isAirQualityService) return null;
    return switch (field.label) {
      _
          when field.label.toLowerCase().contains('sala') &&
              (field.label.toLowerCase().contains('fuel') ||
                  field.label.toLowerCase().contains('qrcode')) =>
        'Ex.: QR-001 / Sala 203',
      'Ponto de coleta' => 'Ex.: Centro da sala',
      'CO₂ (ppm)' => 'Ex.: 800',
      'Umidade relativa (%)' => 'Ex.: 50',
      'Temperatura (°C)' => 'Ex.: 22,5',
      'Velocidade do ar (m/s)' => 'Ex.: 0,3',
      'ID da amostra microbiológica' => 'Ex.: AMB-2025-001',
      _ => null,
    };
  }

  Widget _statusSelector(ChecklistField field) {
    final value = _textAnswers[field.id];
    return SegmentedButton<String>(
      segments: [
        for (final status in _choiceOptionsFor(field))
          ButtonSegment(value: status, label: Text(status)),
      ],
      selected: {if (value != null) value},
      emptySelectionAllowed: true,
      onSelectionChanged: (selection) {
        if (selection.isNotEmpty) {
          setState(() => _textAnswers[field.id] = selection.first);
        }
      },
    );
  }

  List<String> _choiceOptionsFor(ChecklistField field) {
    if (_isMovementService && field.label == 'Tipo de movimentação') {
      return const ['Instalação', 'Retirada', 'Transferência'];
    }
    if (_isMovementService && field.label == 'Estado do equipamento') {
      return const ['Operacional', 'Com Defeito', 'Para Manutenção'];
    }
    if (_isPressureService && field.label == 'Tipo de sala') {
      return const ['Sala Positiva', 'Sala Negativa'];
    }
    if (_isPressureService && field.label == 'Status do filtro HEPA') {
      return const ['OK', 'Sujo', 'Danificado', 'Sem Acesso'];
    }
    if (_isPressureService && field.label == 'Status da sala') {
      return const ['Segura para uso', 'Risco de Contaminação', 'Restrita'];
    }
    if (_isAirQualityService && field.label == 'Tipo de coleta') {
      return const ['Semestral de Rotina', 'Pós-Obras', 'Suspeita de Surto'];
    }
    if (_isAirQualityService && field.label == 'Material particulado') {
      return const ['Limpo', 'Poeira em suspensão'];
    }
    if (_isAirQualityService && field.label == 'Status da qualidade') {
      return const ['Dentro dos Padrões RE 09', 'Acima do Limite'];
    }
    return filterServiceStatusOptions;
  }

  Widget _photoCapture(ChecklistField field) {
    final photo = _photos[field.id];
    final isAirQualityCollectionPhoto =
        _isAirQualityService && field.label == 'Foto da coleta';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (photo != null) ...[
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: Image.memory(
              photo,
              height: 140,
              fit: BoxFit.cover,
              width: double.infinity,
            ),
          ),
          const SizedBox(height: 8),
        ],
        OutlinedButton.icon(
          onPressed: () => _capturePhoto(field),
          icon: Icon(photo == null ? Icons.camera_alt_outlined : Icons.refresh),
          style: isAirQualityCollectionPhoto
              ? OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(42),
                  foregroundColor: const Color(0xFF0D4FC5),
                )
              : null,
          label: Text(
            photo == null
                ? isAirQualityCollectionPhoto
                      ? 'Foto da coleta'
                      : 'Capturar foto'
                : 'Tirar novamente',
          ),
        ),
        if (field.required && photo == null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              'Foto obrigatória.',
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
      ],
    );
  }

  Future<void> _capturePhoto(ChecklistField field) async {
    final source = checklistPhotoSource() == ImageSource.camera
        ? ImageSource.camera
        : await showModalBottomSheet<ImageSource>(
            context: context,
            builder: (context) => SafeArea(
              child: Wrap(
                children: [
                  ListTile(
                    leading: const Icon(Icons.camera_alt_outlined),
                    title: const Text('Usar câmera'),
                    onTap: () => Navigator.pop(context, ImageSource.camera),
                  ),
                  ListTile(
                    leading: const Icon(Icons.photo_library_outlined),
                    title: const Text('Escolher da galeria'),
                    onTap: () => Navigator.pop(context, ImageSource.gallery),
                  ),
                ],
              ),
            ),
          );
    if (source == null) return;
    final picked = await _picker.pickImage(
      source: source,
      imageQuality: 80,
      maxWidth: 1600,
    );
    if (!mounted || picked == null) return;
    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    if (bytes.length > 5 * 1024 * 1024) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('A foto deve ter no máximo 5 MB.')),
      );
      return;
    }
    setState(() => _photos[field.id] = bytes);
  }

  bool _allRequiredAnswered() {
    if (_usesStandardEvidence &&
        !_isPreventiveService &&
        !_isAirQualityService &&
        !hasRequiredFilterStartEvidence(
          hasInitialPhoto: _initialPhoto != null,
          hasGps: _startPosition != null,
        )) {
      return false;
    }
    if (_usesStandardEvidence &&
        !_isAirQualityService &&
        _startPosition == null) {
      return false;
    }
    if (_isDuctService && (_initialPhoto == null || _finalPhoto == null)) {
      return false;
    }
    if (_isAirQualityService && _airQualityRoomPhoto == null) return false;
    if (_isAirQualityService &&
        !_airQualitySamples.any((sample) => sample.isComplete)) {
      return false;
    }
    if (_isAirQualityService && !_hasSectorSignature) {
      return false;
    }
    if (_usesStandardEvidence &&
        !_isAirQualityService &&
        _requiresCycleSignature &&
        !_hasSectorSignature) {
      return false;
    }
    if (_usesStandardEvidence &&
        !_isAirQualityService &&
        !allRequiredPpeConfirmed(
          workAtHeight: _workAtHeight,
          confirmed: _confirmedEpis,
        )) {
      return false;
    }
    for (final field in _visibleFields) {
      if (_isAirQualitySampleField(field)) continue;
      if (!_isFieldRequired(field)) continue;
      switch (field.fieldType) {
        case 'yes_no':
          if (!_yesNoAnswers.containsKey(field.id) ||
              (_yesNoAnswers[field.id] == false &&
                  _requiresNonConformityReason(field) &&
                  (_nonConformityDescriptions[field.id]?.trim().isEmpty ??
                      true))) {
            return false;
          }
        case 'text':
        case 'number':
        case 'status':
          final value = _textAnswers[field.id]?.trim() ?? '';
          if (value.isEmpty) return false;
        case 'photo':
          if (!_photos.containsKey(field.id)) return false;
        case 'signature':
          if (_requiresCycleSignature && !_hasSectorSignature) {
            return false;
          }
      }
    }
    return true;
  }

  bool _isAirQualitySampleField(ChecklistField field) {
    if (!_isAirQualityService) return false;
    final label = field.label.toLowerCase();
    return label.contains('amostra microbiol') || label == 'foto da coleta';
  }

  bool _isAnswered(ChecklistField field) {
    return switch (field.fieldType) {
      'yes_no' => _yesNoAnswers.containsKey(field.id),
      'text' ||
      'number' ||
      'status' => (_textAnswers[field.id]?.trim().isNotEmpty ?? false),
      'photo' => _photos.containsKey(field.id),
      'signature' => _hasSectorSignature,
      _ => false,
    };
  }

  List<String> _pendingChecklistItems() {
    final pending = <String>[];
    if (_isAirQualityService && _airQualityRoomPhoto == null) {
      pending.add('Foto da sala');
    }
    if (_isAirQualityService &&
        !_airQualitySamples.any((sample) => sample.isComplete)) {
      pending.add('Pelo menos uma amostra completa');
    }
    if (_isAirQualityService && !_hasSectorSignature) {
      pending.add('Assinatura do encarregado');
    }
    for (final field in _visibleFields) {
      if (_isAirQualitySampleField(field)) continue;
      if (!_isFieldRequired(field)) continue;
      final missingAnswer = !_isAnswered(field);
      final missingNonConformityReason =
          field.fieldType == 'yes_no' &&
          _yesNoAnswers[field.id] == false &&
          _requiresNonConformityReason(field) &&
          (_nonConformityDescriptions[field.id]?.trim().isEmpty ?? true);
      if (missingAnswer || missingNonConformityReason) {
        pending.add(
          missingNonConformityReason
              ? 'Justificativa: ${field.label}'
              : field.label,
        );
      }
    }
    if (_usesStandardEvidence &&
        !_isPreventiveService &&
        !_isAirQualityService &&
        _initialPhoto == null) {
      pending.add(
        _isPressureService ? 'Foto do local' : 'Foto inicial do equipamento',
      );
    }
    if (_isDuctService && _finalPhoto == null) {
      pending.add('Foto final do equipamento');
    }
    if (_usesStandardEvidence &&
        !_isAirQualityService &&
        _startPosition == null) {
      pending.add('Localização GPS');
    }
    if (_usesStandardEvidence && !_isAirQualityService) {
      for (final epi in requiredPpeForFilter(workAtHeight: _workAtHeight)) {
        if (!_confirmedEpis.contains(epi)) pending.add('EPI: $epi');
      }
    }
    if (_usesStandardEvidence &&
        !_isAirQualityService &&
        _requiresCycleSignature &&
        !_hasSectorSignature) {
      pending.add('Responsável do setor');
    }
    return pending;
  }

  int _pendingRequiredFields() => _pendingChecklistItems().length;

  Future<void> _completeChecklist() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    _formKey.currentState?.save();

    if (_usesStandardEvidence && !await _confirmFilterSummary()) return;
    if (!mounted) return;

    if (widget.submission == null) {
      // Modo demonstração: conclui localmente.
      widget.onComplete();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Checklist concluído localmente. A sincronização será adicionada em fase posterior.',
          ),
        ),
      );
      return;
    }

    setState(() => _submitting = true);
    String? executionId;
    try {
      final submission = widget.submission!;
      final completedAt = DateTime.now().toUtc().toIso8601String();
      final checklistAnswers = <Map<String, dynamic>>[];
      for (final field in _fields) {
        switch (field.fieldType) {
          case 'yes_no':
            final value = _yesNoAnswers[field.id];
            if (value != null) {
              final answer = <String, dynamic>{
                'fieldId': field.id,
                'label': field.label,
                'value': value,
              };
              final issue = _nonConformityDescriptions[field.id]?.trim();
              if (issue != null && issue.isNotEmpty) {
                answer['nonConformity'] = {
                  'reason': 'Nao conformidade',
                  'description': issue,
                };
              }
              checklistAnswers.add(answer);
            }
          case 'text':
          case 'number':
          case 'status':
            final raw = _textAnswers[field.id]?.trim() ?? '';
            if (raw.isNotEmpty) {
              checklistAnswers.add({
                'fieldId': field.id,
                'label': field.label,
                'value': field.fieldType == 'number'
                    ? (double.tryParse(raw.replaceAll(',', '.')) ?? raw)
                    : raw,
                if (field.fieldType == 'number' && _unitFor(field) != null)
                  'unit': _unitFor(field),
              });
            }
          case 'photo':
            final bytes = _photos[field.id];
            if (bytes != null) {
              checklistAnswers.add({
                'fieldId': field.id,
                'value': base64Encode(bytes),
              });
            }
          case 'signature':
            if (_signature != null) {
              checklistAnswers.add({
                'fieldId': field.id,
                'value': base64Encode(_signature!),
              });
            }
        }
      }
      final photos = _photos.values.map((bytes) {
        return {'data': base64Encode(bytes), 'mimeType': 'image/jpeg'};
      }).toList();
      final samples = _airQualitySamples
          .where((sample) => sample.isComplete)
          .map((sample) => sample.toJson())
          .toList();
      for (final sample in _airQualitySamples) {
        if (sample.photo != null) {
          photos.add({
            'kind': 'air_quality_sample:${sample.clientKey}',
            'data': base64Encode(sample.photo!),
            'mimeType': 'image/jpeg',
          });
        }
      }
      if (_initialPhoto != null) {
        photos.insert(0, {
          'kind': _isFilterService ? 'dirty_filter' : 'initial_equipment',
          'data': base64Encode(_initialPhoto!),
          'mimeType': 'image/jpeg',
        });
      }
      if (_airQualityRoomPhoto != null) {
        photos.insert(0, {
          'kind': 'air_quality_room',
          'data': base64Encode(_airQualityRoomPhoto!),
          'mimeType': 'image/jpeg',
        });
      }
      if (_finalPhoto != null) {
        photos.add({
          'kind': 'final_duct',
          'data': base64Encode(_finalPhoto!),
          'mimeType': 'image/jpeg',
        });
      }
      final stableExecutionId = _executionId;
      executionId = stableExecutionId;
      final completedRecord = <String, dynamic>{
        'clientExecutionId': stableExecutionId,
        'orderId': submission.orderId,
        if (submission.roomEvaluationId != null)
          'roomEvaluationId': submission.roomEvaluationId,
        'equipmentId': submission.equipmentId,
        'serviceType': submission.serviceType,
        'startedAt': _startedAt.toUtc().toIso8601String(),
        if (_executionTeamSnapshot != null)
          'executionTeamSnapshot': _executionTeamSnapshot,
        'completedAt': completedAt,
        'gps': _startPosition == null
            ? null
            : {
                'latitude': _startPosition!.latitude,
                'longitude': _startPosition!.longitude,
                'accuracyMeters': _startPosition!.accuracy,
                'capturedAt': _startPosition!.timestamp
                    .toUtc()
                    .toIso8601String(),
              },
        'ppe': {
          'workAtHeight': _workAtHeight,
          'confirmed': _confirmedEpis.toList(),
          'confirmedAt': DateTime.now().toUtc().toIso8601String(),
        },
        'checklistAnswers': checklistAnswers,
        'samples': samples,
        'photos': photos,
        'notes': _notes.isEmpty ? null : _notes,
        'signature': _signature == null ? null : base64Encode(_signature!),
        'robotEvidenceSessionCode': _robotEvidence?.code,
        'robotEvidenceEmailStatus': _robotEvidence?.emailStatus,
        'preventiveFinal': submission.preventiveFinal,
        'responsible': _responsibleRecord == null
            ? null
            : {
                'name': _responsibleRecord!.name,
                'badge': _responsibleRecord!.badge,
                'status': _responsibleRecord!.statusValue,
                'reason': _responsibleRecord!.reason,
                'recordedAt': DateTime.now().toUtc().toIso8601String(),
              },
      };
      final mediaStore = OfflineMediaStore();
      final storedRecord = await mediaStore.storeRecord(
        completedRecord,
        stableExecutionId,
      );
      await OfflineStore.instance.enqueue(
        submission.session,
        stableExecutionId,
        submission.orderId,
        storedRecord,
      );
      if (_isDuctService && _robotWasUsed) {
        unawaited(
          OfflineSyncService(
            api: submission.api,
            session: submission.session,
          ).syncPending(),
        );
        if (!mounted) return;
        setState(() => _submitting = false);
        widget.onComplete();
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Checklist salvo. O link do robô será enviado à empresa quando houver internet.',
            ),
          ),
        );
        Navigator.of(context).pop();
        return;
      }
      final result = await submission.api.syncServices(
        records: [await mediaStore.restoreRecord(storedRecord)],
        token: submission.session.token,
      );

      if (!mounted) return;
      if (result.pending > 0 || result.rejected > 0) {
        final itemResult = result.results.isEmpty
            ? const <String, dynamic>{}
            : result.results.first;
        await OfflineStore.instance.updateOutbox(
          submission.session,
          stableExecutionId,
          result.rejected > 0 ? 'rejected' : 'pending',
          reason: itemResult['reason']?.toString(),
        );
        setState(() => _submitting = false);
        final reasons = result.results
            .map((item) => item['reason'])
            .whereType<String>()
            .toList();
        final reason = reasons.isEmpty ? null : reasons.first;
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              result.pending > 0 || reason == 'robot_evidence_files_required'
                  ? 'Checklist salvo. Envie as fotos ou o vídeo do robô pelo link e finalize novamente.'
                  : 'O serviço não foi sincronizado: ${reason ?? 'verifique as evidências'}.',
            ),
          ),
        );
        return;
      }
      await OfflineStore.instance.removeSynced(
        submission.session,
        stableExecutionId,
      );
      await mediaStore.deleteExecution(stableExecutionId);
      widget.onComplete();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Serviço sincronizado com sucesso.')),
      );
      Navigator.of(context).pop();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            executionId == null
                ? error.message
                : 'Serviço salvo neste aparelho; sincronizará quando houver internet.',
          ),
        ),
      );
      if (executionId != null) {
        widget.onComplete();
        Navigator.of(context).pop();
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            executionId == null
                ? 'Falha ao salvar o serviço.'
                : 'Serviço salvo neste aparelho; sincronizará quando houver internet.',
          ),
        ),
      );
      if (executionId != null) {
        widget.onComplete();
        Navigator.of(context).pop();
      }
    }
  }

  Future<bool> _confirmFilterSummary() async {
    final conformes = _yesNoAnswers.values.where((value) => value).length;
    final pending = _pendingRequiredFields();
    final signaturePending =
        _usesStandardEvidence &&
        _requiresCycleSignature &&
        !_hasSectorSignature;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Resumo do ${_serviceTitle.toLowerCase()}'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('$conformes item(ns) conforme(s)'),
            Text('${_nonConformityDescriptions.length} não conformidade(s)'),
            Text(
              '${_photos.length + (_initialPhoto == null ? 0 : 1) + (_finalPhoto == null ? 0 : 1)} foto(s) anexada(s)',
            ),
            if (signaturePending)
              const Text(
                'Assinatura pendente',
                style: TextStyle(color: Colors.red),
              ),
            if (pending > 0)
              Text(
                '$pending item(ns) pendente(s)',
                style: const TextStyle(color: Colors.red),
              ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Revisar'),
          ),
          FilledButton(
            onPressed: pending == 0 && !signaturePending
                ? () => Navigator.pop(context, true)
                : null,
            child: const Text('Confirmar e finalizar'),
          ),
        ],
      ),
    );
    return confirmed ?? false;
  }
}
