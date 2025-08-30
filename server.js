// server.js：Socket.io服务器核心代码
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

// 1. 创建HTTP服务器并配置跨域
const httpServer = createServer();
const io = new Server(httpServer, {
  cors: {
    origin: "*",  // 开发环境允许所有跨域（生产环境需指定客户端域名）
    methods: ["GET", "POST"],  // 允许的HTTP方法
    credentials: true  // 允许携带Cookie（可选）
  }
});

// 2. 内存缓存：存储在线设备状态（key：设备ID，value：设备状态）
const onlineDevices = {};

// 3. 监听客户端连接
io.on('connection', (socket) => {
  console.log(`新客户端连接：${socket.id}`);

  // （1）客户端绑定设备ID：客户端连接后发送"bindDevice"事件，绑定唯一设备ID
  socket.on('bindDevice', (deviceId) => {
    // 存储socket与设备ID的映射
    socket.deviceId = deviceId;
    // 回复客户端"绑定成功"
    socket.emit('bindSuccess', { deviceId, message: '设备绑定成功' });
    console.log(`设备绑定：${deviceId} -> ${socket.id}`);
  });

  // （2）接收客户端发送的设备状态：更新缓存并转发给目标设备
  socket.on('updateStatus', (data) => {
    const { myDeviceId, partnerDeviceId, status } = data;
    if (!myDeviceId || !partnerDeviceId) {
      socket.emit('error', { message: '缺少设备ID' });
      return;
    }

    // 1. 更新当前设备的状态缓存（包含电量、解锁状态、时间戳）
    onlineDevices[myDeviceId] = {
      ...status,
      timestamp: new Date().getTime()
    };

    // 2. 查找目标设备（partnerDeviceId）的socket连接
    const partnerSocket = Array.from(io.sockets.sockets.values()).find(
      s => s.deviceId === partnerDeviceId
    );

    // 3. 若目标设备在线，转发当前设备的状态
    if (partnerSocket) {
      partnerSocket.emit('receivePartnerStatus', {
        fromDeviceId: myDeviceId,
        status: onlineDevices[myDeviceId]
      });
      console.log(`转发状态：${myDeviceId} -> ${partnerDeviceId}`);
    } else {
      // 目标设备离线，告知当前客户端
      socket.emit('partnerOffline', { message: '对方设备当前离线' });
      console.log(`目标设备离线：${partnerDeviceId}`);
    }
  });

  // （3）转发爱心消息：客户端发送"sendMessage"，转发给目标设备
  socket.on('sendMessage', (data) => {
    const { fromDeviceId, toDeviceId, message } = data;
    if (!fromDeviceId || !toDeviceId) {
      socket.emit('error', { message: '缺少设备ID' });
      return;
    }

    // 查找目标设备的socket
    const targetSocket = Array.from(io.sockets.sockets.values()).find(
      s => s.deviceId === toDeviceId
    );

    if (targetSocket) {
      // 目标设备在线，转发消息
      targetSocket.emit('receiveMessage', {
        fromDeviceId,
        message,
        timestamp: new Date().getTime()
      });
      console.log(`转发消息：${fromDeviceId} -> ${toDeviceId}，内容：${message}`);
    } else {
      // 目标设备离线，告知发送方
      socket.emit('error', { message: '对方设备离线，消息发送失败' });
    }
  });

  // （4）监听客户端断开连接
  socket.on('disconnect', () => {
    if (socket.deviceId) {
      console.log(`设备断开连接：${socket.deviceId}（${socket.id}）`);
      // 可选：保留离线前的状态（便于对方查看最后状态）
      // delete onlineDevices[socket.deviceId]; // 不删除，保留最后状态
    } else {
      console.log(`未绑定设备的客户端断开：${socket.id}`);
    }
  });
});

// 4. 启动服务器：监听3000端口（可修改为其他未占用端口）
const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Socket.io服务器已启动，监听端口：${PORT}`);
  console.log(`服务器地址：http://localhost:${PORT}`);
});