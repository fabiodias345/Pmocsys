import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

int? _asInt(dynamic value) {
  if (value == null) return null;
  if (value is num) return value.toInt();
  return int.tryParse(value.toString());
}

double? _asDouble(dynamic value) {
  if (value == null) return null;
  if (value is num) return value.toDouble();
  return double.tryParse(value.toString());
}

class ApiSession {
  const ApiSession({
    required this.token,
    required this.technician,
    required this.team,
    this.role = 'technician',
  });

  final String token;
  final Map<String, dynamic> technician;
  final Map<String, dynamic> team;
  final String role;

  static String _roleFromToken(String token) {
    try {
      final parts = token.split('.');
      if (parts.length != 2 && parts.length != 3) return 'technician';
      final payloadPart = parts.length == 2 ? parts.first : parts[1];
      final payload =
          jsonDecode(
                utf8.decode(base64Url.decode(base64Url.normalize(payloadPart))),
              )
              as Map<String, dynamic>;
      return payload['role'] as String? ?? 'technician';
    } catch (_) {
      return 'technician';
    }
  }

  String get technicianName =>
      (technician['name'] as String?) ??
      (technician['full_name'] as String?) ??
      '';

  factory ApiSession.fromJson(Map<String, dynamic> json) => ApiSession(
    token: json['token'] as String,
    technician: Map<String, dynamic>.from(json['technician'] as Map),
    team: Map<String, dynamic>.from(json['team'] as Map),
    role: json['role'] as String? ?? _roleFromToken(json['token'] as String),
  );

  Map<String, dynamic> toJson() => {
    'token': token,
    'technician': technician,
    'team': team,
    'role': role,
  };
}

/// Ordem da rota do dia retornada por /app/route.
class RouteOrder {
  const RouteOrder({
    required this.id,
    required this.equipmentId,
    required this.serviceType,
    this.checklistType,
    required this.status,
    required this.scheduledFor,
    required this.fuel,
    required this.qrCode,
    required this.location,
    required this.sector,
    required this.criticality,
    this.preventiveCycleId,
    this.preventiveStage,
    this.preventiveFinal = false,
    this.weatherReason,
    this.serviceDescription,
  });

  final int id;
  final int? equipmentId;
  final String serviceType;
  final String? checklistType;
  final String status;
  final String? scheduledFor;
  final String? fuel;
  final String? qrCode;
  final String? location;
  final String? sector;
  final String? criticality;
  final int? preventiveCycleId;
  final String? preventiveStage;
  final bool? preventiveFinal;
  final String? weatherReason;
  final String? serviceDescription;

  Map<String, dynamic> toJson() => {
    'id': id,
    'equipmentId': equipmentId,
    'serviceType': serviceType,
    'checklistType': checklistType,
    'status': status,
    'scheduledFor': scheduledFor,
    'fuel': fuel,
    'qrCode': qrCode,
    'location': location,
    'sector': sector,
    'criticality': criticality,
    'preventiveCycleId': preventiveCycleId,
    'preventiveStage': preventiveStage,
    'preventiveFinal': preventiveFinal,
    'weatherReason': weatherReason,
    'serviceDescription': serviceDescription,
  };

  factory RouteOrder.fromJson(Map<String, dynamic> json) => RouteOrder(
    id: _asInt(json['id']) ?? 0,
    equipmentId: _asInt(json['equipmentId']),
    serviceType: (json['serviceType'] as String?) ?? '',
    checklistType: json['checklistType'] as String?,
    status: (json['status'] as String?) ?? 'scheduled',
    scheduledFor: json['scheduledFor'] as String?,
    fuel: json['fuel'] as String?,
    qrCode: (json['qrCode'] ?? json['qr_code']) as String?,
    location: json['location'] as String?,
    sector: json['sector'] as String?,
    criticality: json['criticality'] as String?,
    preventiveCycleId: _asInt(json['preventiveCycleId']),
    preventiveStage: json['preventiveStage'] as String?,
    preventiveFinal: json['preventiveFinal'] as bool?,
    weatherReason: json['weatherReason'] as String?,
    serviceDescription: json['serviceDescription'] as String?,
  );
}

class RoomEvaluationTask {
  const RoomEvaluationTask({
    required this.id,
    required this.roomId,
    required this.evaluationType,
    required this.status,
    required this.scheduledFor,
    required this.roomCode,
    this.roomQrCode,
    required this.roomName,
    required this.sector,
    required this.classification,
  });

  final int id;
  final int roomId;
  final String evaluationType;
  final String status;
  final String scheduledFor;
  final String roomCode;
  final String? roomQrCode;
  final String roomName;
  final String? sector;
  final String? classification;

  Map<String, dynamic> toJson() => {
    'id': id,
    'roomId': roomId,
    'evaluationType': evaluationType,
    'status': status,
    'scheduledFor': scheduledFor,
    'roomCode': roomCode,
    'roomQrCode': roomQrCode,
    'roomName': roomName,
    'sector': sector,
    'classification': classification,
  };

  factory RoomEvaluationTask.fromJson(Map<String, dynamic> json) =>
      RoomEvaluationTask(
        id: _asInt(json['id']) ?? 0,
        roomId: _asInt(json['roomId']) ?? 0,
        evaluationType: json['evaluationType'] as String? ?? '',
        status: json['status'] as String? ?? 'scheduled',
        scheduledFor: json['scheduledFor'] as String? ?? '',
        roomCode: json['roomCode'] as String? ?? '',
        roomQrCode: json['roomQrCode'] as String?,
        roomName: json['roomName'] as String? ?? '',
        sector: json['sector'] as String?,
        classification: json['classification'] as String?,
      );
}

/// Campo do dicionário de checklists (service_checklist_fields).
class ChecklistField {
  const ChecklistField({
    required this.id,
    required this.label,
    required this.fieldType,
    required this.required,
    this.minValue,
    this.maxValue,
    this.unit,
    this.helpText,
  });

  final int id;
  final String label;
  final String fieldType; // yes_no | text | number | photo | signature
  final bool required;
  final double? minValue;
  final double? maxValue;
  final String? unit;
  final String? helpText;

  Map<String, dynamic> toJson() => {
    'id': id,
    'label': label,
    'field_type': fieldType,
    'required': required,
    'min_value': minValue,
    'max_value': maxValue,
    'unit': unit,
    'help_text': helpText,
  };

  factory ChecklistField.fromJson(Map<String, dynamic> json) => ChecklistField(
    id: _asInt(json['id']) ?? 0,
    label: (json['label'] as String?) ?? '',
    fieldType: (json['field_type'] as String?) ?? 'text',
    required: (json['required'] as bool?) ?? true,
    minValue: _asDouble(json['min_value']),
    maxValue: _asDouble(json['max_value']),
    unit: json['unit'] as String?,
    helpText: json['help_text'] as String?,
  );
}

/// Checklist (service_checklist_defs + fields) da rota do dia.
class RouteChecklist {
  const RouteChecklist({
    required this.id,
    required this.serviceType,
    required this.version,
    required this.fields,
  });

  final int id;
  final String serviceType;
  final int version;
  final List<ChecklistField> fields;

  Map<String, dynamic> toJson() => {
    'id': id,
    'service_type': serviceType,
    'version': version,
    'fields': fields.map((field) => field.toJson()).toList(),
  };

  factory RouteChecklist.fromJson(Map<String, dynamic> json) => RouteChecklist(
    id: _asInt(json['id']) ?? 0,
    serviceType: (json['service_type'] as String?) ?? '',
    version: _asInt(json['version']) ?? 1,
    fields: (json['fields'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(ChecklistField.fromJson)
        .toList(),
  );
}

/// Resposta da rota do dia.
class DayRoute {
  const DayRoute({
    required this.date,
    required this.team,
    required this.technician,
    required this.orders,
    required this.checklists,
    this.roomEvaluations = const [],
    this.taskCounts = const {},
    this.executionTeamSnapshot,
  });

  final String date;
  final Map<String, dynamic> team;
  final Map<String, dynamic> technician;
  final List<RouteOrder> orders;
  final List<RouteChecklist> checklists;
  final List<RoomEvaluationTask> roomEvaluations;
  final Map<String, int> taskCounts;
  final Map<String, dynamic>? executionTeamSnapshot;

  Map<String, dynamic> toJson() => {
    'date': date,
    'team': team,
    'technician': technician,
    'orders': orders.map((order) => order.toJson()).toList(),
    'checklists': checklists.map((checklist) => checklist.toJson()).toList(),
    'roomEvaluations': roomEvaluations.map((task) => task.toJson()).toList(),
    'taskCounts': taskCounts,
    if (executionTeamSnapshot != null) 'executionTeamSnapshot': executionTeamSnapshot,
  };

  factory DayRoute.fromJson(Map<String, dynamic> json) => DayRoute(
    date: (json['date'] as String?) ?? '',
    team: Map<String, dynamic>.from(json['team'] as Map? ?? const {}),
    technician: Map<String, dynamic>.from(
      json['technician'] as Map? ?? const {},
    ),
    orders: (json['orders'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(RouteOrder.fromJson)
        .toList(),
    checklists: (json['checklists'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(RouteChecklist.fromJson)
        .toList(),
    roomEvaluations: (json['roomEvaluations'] as List? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(RoomEvaluationTask.fromJson)
        .toList(),
    taskCounts: (json['taskCounts'] as Map? ?? {}).map(
      (key, value) => MapEntry(key.toString(), _asInt(value) ?? 0),
    ),
    executionTeamSnapshot: json['executionTeamSnapshot'] is Map
        ? Map<String, dynamic>.from(json['executionTeamSnapshot'] as Map)
        : null,
  );

  RouteChecklist? checklistFor(String serviceType) {
    for (final checklist in checklists) {
      if (checklist.serviceType == serviceType) return checklist;
    }
    if (serviceType == 'air_curtain') {
      for (final checklist in checklists) {
        if (checklist.serviceType == 'exhaust') return checklist;
      }
    }
    if (serviceType == 'exhaust' || serviceType == 'air_curtain') {
      for (final checklist in checklists) {
        if (checklist.serviceType == 'corrective') return checklist;
      }
    }
    return null;
  }
}

/// Estado do cadastro do técnico (GET /app/profile-status).
class ProfileStatus {
  const ProfileStatus({
    required this.complete,
    required this.missing,
    required this.needsRecheck,
  });

  final bool complete;
  final List<String> missing;
  final bool needsRecheck;

  factory ProfileStatus.fromJson(Map<String, dynamic> json) => ProfileStatus(
    complete: (json['complete'] as bool?) ?? false,
    missing: (json['missing'] as List? ?? []).map((e) => e.toString()).toList(),
    needsRecheck: (json['needsRecheck'] as bool?) ?? true,
  );
}

/// Resultado da sincronização (POST /app/sync).
class SyncResult {
  const SyncResult({
    required this.synced,
    required this.pending,
    required this.rejected,
    required this.results,
  });

  final int synced;
  final int pending;
  final int rejected;
  final List<Map<String, dynamic>> results;

  factory SyncResult.fromJson(Map<String, dynamic> json) => SyncResult(
    synced: _asInt(json['synced']) ?? 0,
    pending: _asInt(json['pending']) ?? 0,
    rejected: _asInt(json['rejected']) ?? 0,
    results: (json['results'] as List? ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList(),
  );
}

class RobotEvidenceSession {
  const RobotEvidenceSession({
    required this.code,
    required this.uploadUrl,
    required this.status,
    this.emailStatus = 'pending',
  });
  final String code;
  final String uploadUrl;
  final String status;
  final String emailStatus;
  factory RobotEvidenceSession.fromJson(Map<String, dynamic> json) =>
      RobotEvidenceSession(
        code: json['code'] as String? ?? '',
        uploadUrl: json['uploadUrl'] as String? ?? '',
        status: json['status'] as String? ?? 'AGUARDANDO ARQUIVOS',
        emailStatus: json['emailStatus'] as String? ?? 'pending',
      );
}

class ApiClient {
  ApiClient({String? baseUrl}) : baseUrl = baseUrl ?? _configuredApiUrl();

  final String baseUrl;

  static String _configuredApiUrl() {
    const configured = String.fromEnvironment('PMOC_API_URL');
    return configured.trim().isNotEmpty ? configured.trim() : _defaultApiUrl();
  }

  static String _defaultApiUrl() {
    // No Android emulator, localhost aponta para o próprio aparelho.
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'https://pmoc.vps11788.panel.icontainer.site/api';
    }
    return 'http://localhost:3003';
  }

  /// Login do técnico no APK (POST /app/login). Usa login+senha do cadastro.
  Future<ApiSession> loginApp({
    required String login,
    required String password,
  }) async {
    final http.Response response;
    try {
      response = await http
          .post(
            Uri.parse('$baseUrl/app/login'),
            headers: const {'content-type': 'application/json'},
            body: jsonEncode({
              'login': login.trim().toLowerCase(),
              'password': password,
            }),
          )
          .timeout(const Duration(seconds: 12));
    } on http.ClientException {
      throw ApiException(
        'Falha de conexão com o servidor. Verifique o Wi-Fi ou os dados móveis.',
      );
    } on TimeoutException {
      throw ApiException('O servidor demorou para responder. Tente novamente.');
    }
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return ApiSession.fromJson(payload);
  }

  /// Rota do dia da equipe do técnico (GET /app/route?date=YYYY-MM-DD).
  Future<DayRoute> fetchRoute({required String date, String? token}) async {
    final response = await http
        .get(
          Uri.parse('$baseUrl/app/route?date=$date'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 12));
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return DayRoute.fromJson(payload);
  }

  Future<DayRoute> fetchOpenTasks({String? token, String? serviceType}) async {
    final response = await http
        .get(
          Uri.parse('$baseUrl/app/tasks').replace(
            queryParameters: serviceType == null
                ? null
                : {'serviceType': serviceType},
          ),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 20));
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return DayRoute.fromJson(payload);
  }

  Future<void> registerPushInstallation({
    required String token,
    required String fid,
  }) async {
    final response = await http
        .post(
          Uri.parse('$baseUrl/app/push-installations'),
          headers: _headers(token, json: true),
          body: jsonEncode({'fid': fid}),
        )
        .timeout(const Duration(seconds: 12));
    if (response.statusCode != 200)
      throw ApiException(_messageFor(_decode(response)));
  }

  Future<List<Map<String, dynamic>>> fetchTaskNotification({
    required String token,
    required int batchId,
  }) async {
    final response = await http
        .get(
          Uri.parse('$baseUrl/app/task-notifications/$batchId'),
          headers: _headers(token),
        )
        .timeout(const Duration(seconds: 12));
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return (payload['tasks'] as List? ?? const [])
        .whereType<Map>()
        .map((task) => Map<String, dynamic>.from(task))
        .toList();
  }

  /// Lista os equipamentos autorizados para a sessão atual.
  Future<List<EquipmentRecord>> fetchEquipment({required String token}) async {
    final response = await http.get(
      Uri.parse('$baseUrl/app/equipment'),
      headers: _headers(token),
    );
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return (payload['equipment'] as List? ?? const [])
        .whereType<Map>()
        .map(
          (item) => EquipmentRecord.fromJson(Map<String, dynamic>.from(item)),
        )
        .toList();
  }

  /// Lista unidades que o perfil autenticado pode usar no cadastro.
  Future<List<UnitRecord>> fetchUnits({required String token}) async {
    final response = await http.get(
      Uri.parse('$baseUrl/units'),
      headers: _headers(token),
    );
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return (payload['units'] as List? ?? const [])
        .whereType<Map>()
        .map((item) => UnitRecord.fromJson(Map<String, dynamic>.from(item)))
        .toList();
  }

  Future<void> createEquipment({
    required String token,
    required Map<String, dynamic> equipment,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/equipment'),
      headers: _headers(token, json: true),
      body: jsonEncode(equipment),
    );
    final payload = _decode(response);
    if (response.statusCode != 201) throw ApiException(_messageFor(payload));
  }

  Future<TeamReport> fetchTeamReport({
    required String token,
    required DateTime from,
    required DateTime to,
  }) async {
    String date(DateTime value) =>
        '${value.year.toString().padLeft(4, '0')}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')}';
    final uri = Uri.parse(
      '$baseUrl/app/reports/team',
    ).replace(queryParameters: {'from': date(from), 'to': date(to)});
    final response = await http.get(uri, headers: _headers(token));
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return TeamReport.fromJson(payload);
  }

  /// Sincroniza registros concluídos (POST /app/sync).
  Future<SyncResult> syncServices({
    required List<Map<String, dynamic>> records,
    required String token,
  }) async {
    final response = await http
        .post(
          Uri.parse('$baseUrl/app/sync'),
          headers: _headers(token, json: true),
          body: jsonEncode({'records': records}),
        )
        .timeout(const Duration(seconds: 20));
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return SyncResult.fromJson(payload);
  }

  Future<String> createAirQualityLabLink({
    required String token,
    required int orderId,
    int? equipmentId,
    int? roomEvaluationId,
    String? sampleId,
    String? sampleKey,
  }) async {
    final response = await http.post(
      Uri.parse('$baseUrl/app/air-quality/lab-link'),
      headers: _headers(token, json: true),
      body: jsonEncode({
        'orderId': orderId,
        if (equipmentId != null) 'equipmentId': equipmentId,
        if (roomEvaluationId != null) 'roomEvaluationId': roomEvaluationId,
        if (sampleId != null && sampleId.trim().isNotEmpty)
          'sampleId': sampleId.trim(),
        if (sampleKey != null && sampleKey.trim().isNotEmpty)
          'sampleKey': sampleKey.trim(),
      }),
    );
    final payload = _decode(response);
    if (response.statusCode != 200 && response.statusCode != 201) {
      throw ApiException(_messageFor(payload));
    }
    return (payload['labUrl'] as String?) ??
        (payload['uploadUrl'] as String?) ??
        '';
  }

  Future<RobotEvidenceSession> createRobotEvidenceSession({
    required String token,
    required int orderId,
    required int equipmentId,
    required String clientExecutionId,
    String? sessionCode,
    String? ductSection,
    String? robotId,
  }) async {
    final response = await http
        .post(
          Uri.parse('$baseUrl/app/robot-evidence/session'),
          headers: _headers(token, json: true),
          body: jsonEncode({
            'orderId': orderId,
            'equipmentId': equipmentId,
            'clientExecutionId': clientExecutionId,
            if (sessionCode != null) 'sessionCode': sessionCode,
            if (ductSection != null && ductSection.trim().isNotEmpty)
              'ductSection': ductSection.trim(),
            if (robotId != null && robotId.trim().isNotEmpty)
              'robotId': robotId.trim(),
          }),
        )
        .timeout(const Duration(seconds: 12));
    final payload = _decode(response);
    if (response.statusCode != 201) throw ApiException(_messageFor(payload));
    return RobotEvidenceSession.fromJson(payload);
  }

  Future<RobotEvidenceSession> fetchRobotEvidenceSession({
    required String token,
    required String code,
  }) async {
    final response = await http.get(
      Uri.parse('$baseUrl/app/robot-evidence/$code'),
      headers: _headers(token),
    );
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return RobotEvidenceSession.fromJson(payload);
  }

  /// Estado do cadastro de identificação (GET /app/profile-status).
  Future<ProfileStatus> fetchProfileStatus({required String token}) async {
    final response = await http.get(
      Uri.parse('$baseUrl/app/profile-status'),
      headers: _headers(token),
    );
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
    return ProfileStatus.fromJson(payload);
  }

  /// Envia a foto de identificação do técnico (POST /app/profile-photo).
  /// [bytes] são os bytes da imagem; [mimeType] ex.: image/jpeg.
  Future<void> uploadProfilePhoto({
    required List<int> bytes,
    required String mimeType,
    required String token,
  }) async {
    final base64 = base64Encode(bytes);
    final response = await http.post(
      Uri.parse('$baseUrl/app/profile-photo'),
      headers: _headers(token, json: true),
      body: jsonEncode({'photoData': 'data:$mimeType;base64,$base64'}),
    );
    final payload = _decode(response);
    if (response.statusCode != 200) throw ApiException(_messageFor(payload));
  }

  Map<String, String> _headers(String? token, {bool json = false}) => {
    if (json) 'content-type': 'application/json',
    if (token != null && token.isNotEmpty) 'authorization': 'Bearer $token',
  };

  Map<String, dynamic> _decode(http.Response response) {
    try {
      final decoded = jsonDecode(response.body);
      return decoded is Map<String, dynamic> ? decoded : <String, dynamic>{};
    } on FormatException {
      if (response.statusCode == 413) {
        throw const ApiException(
          'Anexos excedem o limite de envio do servidor (HTTP 413).',
        );
      }
      throw ApiException(
        'A API retornou uma página HTML em vez de JSON (HTTP ${response.statusCode}).',
      );
    }
  }

  String _messageFor(Map<String, dynamic> payload) {
    return switch (payload['error']) {
      'invalid_credentials' => 'Login ou senha incorretos.',
      'technician_not_found' => 'Técnico não encontrado.',
      'technician_without_team' => 'Técnico sem equipe vinculada.',
      'records_required' => 'Nenhum registro para sincronizar.',
      'payload_too_large' =>
        'Anexos excedem o limite de envio do servidor. Reduza as fotos.',
      'order_not_found_or_not_yours' =>
        'Ordem não encontrada ou de outra equipe.',
      'unauthorized' => 'Sessão expirada. Faça login novamente.',
      'invalid_date' => 'Data inválida.',
      'invalid_date_range' => 'Período do relatório inválido.',
      'team_report_forbidden' => 'Relatório indisponível para esta equipe.',
      'duplicate_equipment_identifier' => 'FUEL ou QR Code já está em uso.',
      'unit_and_equipment_required' => 'Informe a unidade e o equipamento.',
      'unit_not_found' => 'Unidade não encontrada ou sem permissão.',
      'invalid_photo' => 'Foto inválida (máximo 5 MB).',
      _ => 'Não foi possível acessar a API PMOC.',
    };
  }
}

class UnitRecord {
  const UnitRecord({
    required this.id,
    required this.name,
    this.clientName,
    this.establishmentCode,
  });

  final int id;
  final String name;
  final String? clientName;
  final String? establishmentCode;

  factory UnitRecord.fromJson(Map<String, dynamic> json) => UnitRecord(
    id: _asInt(json['id']) ?? 0,
    name: json['name'] as String? ?? '',
    clientName: json['client_name'] as String?,
    establishmentCode: json['establishment_code'] as String?,
  );
}

class TeamReport {
  const TeamReport({
    required this.teamName,
    required this.from,
    required this.to,
    required this.total,
    required this.completed,
    required this.pending,
    required this.missingEvidence,
    required this.rows,
  });

  final String teamName;
  final String from;
  final String to;
  final int total;
  final int completed;
  final int pending;
  final int missingEvidence;
  final List<TeamReportRow> rows;

  factory TeamReport.fromJson(Map<String, dynamic> json) {
    final filters = Map<String, dynamic>.from(json['filters'] as Map? ?? {});
    final summary = Map<String, dynamic>.from(json['summary'] as Map? ?? {});
    return TeamReport(
      teamName: json['teamName'] as String? ?? 'Minha equipe',
      from: filters['from'] as String? ?? '',
      to: filters['to'] as String? ?? '',
      total: _asInt(summary['total']) ?? 0,
      completed: _asInt(summary['completed']) ?? 0,
      pending: _asInt(summary['pending']) ?? 0,
      missingEvidence: _asInt(summary['missingEvidence']) ?? 0,
      rows: (json['rows'] as List? ?? const [])
          .whereType<Map>()
          .map((row) => TeamReportRow.fromJson(Map<String, dynamic>.from(row)))
          .toList(),
    );
  }
}

class TeamReportRow {
  const TeamReportRow({
    required this.performedAt,
    required this.serviceType,
    required this.status,
    this.fuel,
    this.qrCode,
    this.location,
    required this.hasChecklist,
    required this.hasPhotos,
    required this.hasSignature,
    required this.hasGps,
  });

  final DateTime? performedAt;
  final String serviceType;
  final String status;
  final String? fuel;
  final String? qrCode;
  final String? location;
  final bool hasChecklist;
  final bool hasPhotos;
  final bool hasSignature;
  final bool hasGps;

  factory TeamReportRow.fromJson(Map<String, dynamic> json) => TeamReportRow(
    performedAt: DateTime.tryParse(json['performed_at']?.toString() ?? ''),
    serviceType: json['service_type'] as String? ?? '',
    status: json['status'] as String? ?? '',
    fuel: json['fuel'] as String?,
    qrCode: json['qr_code'] as String?,
    location: json['location'] as String?,
    hasChecklist: json['has_checklist'] == true,
    hasPhotos: json['has_photos'] == true,
    hasSignature: json['has_signature'] == true,
    hasGps: json['has_gps'] == true,
  );
}

class EquipmentRecord {
  const EquipmentRecord({
    required this.qrCode,
    required this.fuel,
    required this.model,
    required this.manufacturer,
    required this.serialNumber,
    required this.capacityLabel,
    required this.location,
    required this.sector,
    required this.unitName,
    required this.establishmentCode,
    required this.establishmentName,
    required this.criticality,
  });
  final String? qrCode;
  final String? fuel;
  final String? model;
  final String? manufacturer;
  final String? serialNumber;
  final String? capacityLabel;
  final String? location;
  final String? sector;
  final String? unitName;
  final String? establishmentCode;
  final String? establishmentName;
  final String? criticality;

  factory EquipmentRecord.fromJson(Map<String, dynamic> json) =>
      EquipmentRecord(
        qrCode: (json['qr_code'] ?? json['qrCode']) as String?,
        fuel: json['fuel'] as String?,
        model: json['model'] as String?,
        manufacturer: json['manufacturer'] as String?,
        serialNumber: json['serial_number'] as String?,
        capacityLabel: json['capacity_label'] as String?,
        location: json['location'] as String?,
        sector: json['sector'] as String?,
        unitName: json['unit_name'] as String?,
        establishmentCode: json['establishment_code'] as String?,
        establishmentName: json['establishment_name'] as String?,
        criticality: json['criticality'] as String?,
      );

  Map<String, dynamic> toJson() => {
    'qr_code': qrCode,
    'fuel': fuel,
    'model': model,
    'manufacturer': manufacturer,
    'serial_number': serialNumber,
    'capacity_label': capacityLabel,
    'location': location,
    'sector': sector,
    'unit_name': unitName,
    'establishment_code': establishmentCode,
    'establishment_name': establishmentName,
    'criticality': criticality,
  };
}

class ApiException implements Exception {
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}
