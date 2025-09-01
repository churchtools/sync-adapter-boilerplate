'use strict';

import winston from 'winston';
import WinstonGraylog2 from 'winston-graylog2';
import config from '../config.js';

const loggerOptions = {
    levels: {
        invoice: 0,
        error: 1,
        warn: 2,
        action: 3,
        info: 4,
        debug: 5
    },
    transports: []
};

if (!config.logging.graylog.silent) {
    loggerOptions.transports.push(
        new WinstonGraylog2({
            name: 'graylog',
            level: config.logging.level,
            silent: false,
            graylog: {
                servers: [
                    {
                        host: config.logging.graylog.host,
                        port: config.logging.graylog.port
                    }
                ],
                facility: config.logging.graylog.facility
            }
        })
    );
}

if (config.logging.console) {
    loggerOptions.transports.push(
        new winston.transports.Console({
            format: winston.format.combine(
                winston.format.colorize(),
                winston.format.printf(info => {
                    return `[${info.level}]: ${info.message}`;
                })
            ),
            level: config.logging.level,
            stderrLevels: ['error', 'fatal']
        })
    );
}

if (config.logging.file) {
    loggerOptions.transports.push(
        new winston.transports.File({
            format: winston.format.combine(
                winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
                winston.format.printf(info => {
                    return `${info.timestamp} [${info.level}]: ${info.message}`;
                })
            ),
            level: config.logging.level,
            name: 'file#' + config.logging.level,
            filename: config.logging.path,
            colorize: true
        })
    );
}

const logger = new winston.Logger(loggerOptions);

winston.config.addColors({
    error: 'red',
    info: 'green',
    warn: 'yellow',
    action: 'yellow',
    debug: 'grey'
});

let id = 0;
const log = function (module, level, message, metadata) {
    logger.log(level, id + ' [' + module + '] ' + message + (metadata ? ' ' + JSON.stringify(metadata) : ''));
    id += 1;
};

/**
 * @param {{ module: string }} options
 */
export const getLogger = function (options) {
    return {
        error: function (message, metadata) {
            log(options.module, 'error', message, metadata);
        },
        info: function (message, metadata) {
            log(options.module, 'info', message, metadata);
        },
        action: function (message, metadata) {
            log(options.module, 'action', message, metadata);
        },
        warn: function (message, metadata) {
            log(options.module, 'warn', message, metadata);
        },
        debug: function (message, metadata) {
            log(options.module, 'debug', message, metadata);
        }
    };
};
